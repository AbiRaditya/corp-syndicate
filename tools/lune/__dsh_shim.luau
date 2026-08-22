--[[
	__dsh_shim: the roblox-ts compatibility layer for running compiled
	out/**/*.luau files under Lune, outside Roblox.

	The runner patches each compiled file's header
		local TS = require(game:GetService("ReplicatedStorage"):...)
	into a require of this module plus a per-file `script` binding. This
	module then resolves TS.import(...) path segments to filesystem
	requires under the mirrored out/ tree.

	Supported import shapes (exactly what rbxtsc v3 emits for this project):
	  TS.import(script, game:GetService("ReplicatedStorage"), "TS", ...)
	      → out/shared/<segments>
	  TS.import(script, game:GetService("ServerScriptService"), "TS", ...)
	      → out/server/<segments>
	  TS.import(script, script.Parent, "<Sibling>")
	      → <dir of requiring file>/<Sibling>
]]

local cache = {}

local function rawRequire(relpath)
	local hit = cache[relpath]
	if hit ~= nil then
		return hit
	end
	local mod = require("./" .. relpath)
	cache[relpath] = mod
	return mod
end

local Shim = {}

-- ── Fake instance graph ────────────────────────────────────────────────

local fakeGame -- forward declaration

local function makeNode(path, name, tsdir)
	local node = {}
	node.__dsh_path = path
	node.__dsh_tsdir = tsdir
	node.Name = name
	if path ~= nil then
		local dirPath = string.match(path, "^(.+)/[^/]+$")
		node.Parent = makeNode(dirPath, dirPath and string.match(dirPath, "[^/]+$") or "", nil)
	end
	return node
end

fakeGame = {
	__dsh_path = nil,
	Name = "game",
	GetService = function(_self, serviceName)
		if serviceName == "ReplicatedStorage" then
			return makeNode("out", "ReplicatedStorage", "shared")
		elseif serviceName == "ServerScriptService" then
			return makeNode("out", "ServerScriptService", "server")
		elseif serviceName == "StarterPlayerScripts" then
			return makeNode("out", "StarterPlayerScripts", "client")
		elseif serviceName == "ServerStorage" then
			return makeNode("out", "ServerStorage", "tests")
		elseif serviceName == "RunService" then
			return {
				IsStudio = function()
					return false
				end,
				IsRunning = function()
					return true
				end,
				IsClient = function()
					return true
				end,
				IsServer = function()
					return true
				end,
			}
		else
			return makeNode(nil, serviceName, nil)
		end
	end,
	IsLoaded = function()
		return true
	end,
}

function Shim.module(relpath)
	-- relpath: "out/server/factory/Simulation"
	local dirPath = string.match(relpath, "^(.+)/[^/]+$")
	local baseName = string.match(relpath, "[^/]+$")
	local self = {}
	self.__dsh_path = relpath
	self.__dsh_tsdir = nil
	self.Name = baseName
	self.Parent = {
		__dsh_path = dirPath,
		__dsh_tsdir = nil,
		Name = dirPath and string.match(dirPath, "[^/]+$") or "",
	}
	return self
end

-- ── TS.import resolution ──────────────────────────────────────────────

local function isInstance(v)
	return type(v) == "table" and v.__dsh_path ~= nil
end

local TS = {}

function TS.import(scriptInst, ...)
	local args = table.pack(...)

	-- The base is the LAST instance argument; strings after it are segments.
	local basePath = nil
	local tsdir = nil
	local lastInstanceIdx = 0
	for i = 1, args.n do
		if isInstance(args[i]) then
			lastInstanceIdx = i
		end
	end
	assert(lastInstanceIdx >= 1, "TS.import: no base instance found")
	basePath = args[lastInstanceIdx].__dsh_path
	tsdir = args[lastInstanceIdx].__dsh_tsdir

	local segments = {}
	for i = lastInstanceIdx + 1, args.n do
		local seg = args[i]
		assert(type(seg) == "string", "TS.import: non-string segment after base instance")
		if tsdir ~= nil and basePath == "out" and (seg == "TS" or seg == "TSTests") then
			seg = tsdir -- ReplicatedStorage.TS → shared; ServerStorage.TSTests → tests
			tsdir = nil
		end
		table.insert(segments, seg)
	end

	local relpath = basePath
	for _, seg in ipairs(segments) do
		relpath = relpath .. "/" .. seg
	end
	return rawRequire(relpath)
end

Shim.TS = TS
Shim.game = fakeGame

return Shim
