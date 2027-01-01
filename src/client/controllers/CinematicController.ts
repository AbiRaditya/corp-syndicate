/** Plays whatever cinematic the server starts, and tells it how that ended. */

import { CinematicPlayer } from "client/cinematic/CinematicPlayer";
import { BodyPoser } from "client/combat/BodyPoser";
import { FacePlayer } from "client/face/FacePlayer";
import { Show } from "shared/cinematic/showing";
import { RemoteName, waitForRemote } from "shared/remotes";

export function startCinematics(poser: BodyPoser, faces: FacePlayer): CinematicPlayer {
	const player = new CinematicPlayer(poser, faces);
	const remote = waitForRemote(RemoteName.Cinematic);
	remote.OnClientEvent.Connect((message) => {
		// Only a number is the one that has to stop.
		if (typeIs(message, "number")) {
			player.stop(message);
			return;
		}
		const show = message as Show;
		player.play(show, (how) => remote.FireServer(show.run, how));
	});
	return player;
}
