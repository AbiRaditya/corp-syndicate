--[[
	run_tests.luau — the headless test runner (Lune).

	1. Patches compiled out/{shared,server,tests}/**/*.luau headers into a
	   Lune-compatible form under .lunecache/ (mirroring out/).
	2. Injects the Roblox globals pure-logic modules touch at load time.
	3. Requires every out/tests/** spec (side effect: suite registration).
	4. Runs all suites via the framework; exit 1 on any failure.

	Must be invoked from the repository root:
	  lune run tools/lune/run_tests [-- --update-goldens]
]]

local fs = require("@lune/fs")
local process = require("@lune/process")
local roblox = require("@lune/roblox")

-- fs paths resolve against the process CWD (expected: repo root);
-- require() resolves against THIS script's directory (<repo>/tools/lune/).
local OUT = "out"
local CACHE = ".lunecache"
local GOLDEN = "tools/golden"
local CACHE_REQUIRE_PREFIX = "../../.lunecache"

local function exists(p)
	local ok, meta = pcall(fs.metadata, p)
	return ok and meta ~= nil
end

-- ── CLI args ───────────────────────────────────────────────────────────

local updateGoldens = false
for _, argValue in process.args do
	if argValue == "--update-goldens" then
		updateGoldens = true
	end
end

-- ── Globals injection ──────────────────────────────────────────────────

_G.Color3 = roblox.Color3
_G.Vector3 = roblox.Vector3
_G.CFrame = roblox.CFrame
_G.__DSH_TEST_IO = {
	readFile = function(name)
		local path = GOLDEN .. "/" .. name .. ".txt"
		local ok, content = pcall(fs.readFile, path)
		if ok then
			return content
		end
		return nil
	end,
	writeFile = function(name, content)
		fs.writeDir(GOLDEN)
		fs.writeFile(GOLDEN .. "/" .. name .. ".txt", content)
	end,
	updateGoldens = updateGoldens,
}

-- ── Patching ───────────────────────────────────────────────────────────

local function listLuauFiles(dir, prefix, acc)
	for _, entry in fs.readDir(dir) do
		local child = dir .. "/" .. entry
		local rel = prefix .. entry
		local ok, meta = pcall(fs.metadata, child)
		if ok and meta ~= nil then
			if meta.kind == "dir" then
				listLuauFiles(child, rel .. "/", acc)
			elseif string.match(entry, "%.luau$") then
				table.insert(acc, { abs = child, rel = string.match(rel, "^(.*)%.luau$") })
			end
		end
	end
	return acc
end

local function depthOf(relpath)
	local n = 0
	for _ in string.gmatch(relpath, "/") do
		n += 1
	end
	return n -- number of directories below the cache root
end

-- Datatypes that exist in Roblox but not under Lune. _G holds them; a module needs a local.
local DATATYPES = { "Vector3", "CFrame", "Color3" }

local function patchFile(file)
	local source = fs.readFile(file.abs)
	local given = ""
	for _, name in DATATYPES do
		if string.find(source, name .. ".new", 1, true) then
			given ..= `local {name} = _G.{name} `
		end
	end
	source = given .. source
	if not string.find(source, "local TS = require(game:GetService", 1, true) then
		-- No RuntimeLib header (no imports): copy through untouched.
		local outPath = CACHE .. "/out/" .. file.rel .. ".luau"
		fs.writeDir(string.match(outPath, "^(.+)/[^/]+$"))
		fs.writeFile(outPath, source)
		return false
	end
	local prefix = string.rep("../", depthOf(file.rel) + 1)
	local header = table.concat({
		string.format('local __dsh = require("%s__dsh_shim")', prefix),
		string.format('local script = __dsh.module("out/%s")', file.rel),
		"local TS = __dsh.TS",
		"local game = __dsh.game",
	}, "\n")

	local patched = string.gsub(source, "local TS = require%(.-%)\n", header .. "\n", 1)
	if patched == source then
		error(`failed to patch header of {file.rel}`)
	end

	local outPath = CACHE .. "/out/" .. file.rel .. ".luau"
	fs.writeDir(string.match(outPath, "^(.+)/[^/]+$"))
	fs.writeFile(outPath, patched)
	return true
end

-- ── Main ───────────────────────────────────────────────────────────────

if not exists(OUT) then
	print("[runner] FATAL: out/ missing — run `pnpm build` first")
	process.exit(2)
end

-- Fresh cache per invocation so stale patched files never mask build changes.
pcall(function()
	for _, entry in fs.readDir(CACHE) do
		pcall(fs.remove, CACHE .. "/" .. entry)
	end
end)

local files = listLuauFiles(OUT, "", {})
local patchedCount = 0
for _, f in files do
	if patchFile(f) then
		patchedCount += 1
	end
end
print(`[runner] patched {patchedCount}/{#files} modules into .lunecache`)

-- Copy the shim into the cache root (it uses ./-relative requires).
fs.writeFile((CACHE .. "/__dsh_shim.luau"), fs.readFile("tools/lune/__dsh_shim.luau"))

-- Inject the fake DataModel before any compiled module runs.
_G.game = require(`{CACHE_REQUIRE_PREFIX}/__dsh_shim`).game

-- Require every spec module (registration happens at require time).
local specCount = 0
for _, f in files do
	if string.match(f.rel, "^tests/") and not string.match(f.rel, "^tests/helpers/") then
		specCount += 1
		require(`{CACHE_REQUIRE_PREFIX}/out/{f.rel}`)
	end
end
print(`[runner] loaded {specCount} spec modules`)

local framework = require(`{CACHE_REQUIRE_PREFIX}/out/tests/framework`)
local allPassed = framework.runAllSuites()
process.exit(allPassed and 0 or 1)
