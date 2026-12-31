# Playroom test tool

Playroom SDK 1.7.0 · [Developer guide](https://joinplayroom.in/developers/sdk)

Play your web export with saves and 2 to 4 players on your own computer, before you upload it. Nothing leaves your computer. You need Node 26.

```sh
cd multiplayer-server
npm ci --ignore-scripts
npm run simulate -- 2 "/full/path/to/your/export"
```

Open the address it prints. **Frame** shows your game at the sizes Playroom gives it, and what covers it in full screen. Leave the path out to try the two sample games. With your own game server, add its file as a last argument.

`multiplayer-server` is also a complete example of a game server that Playroom can send players to. Playroom does not run game servers: you host it. Its README explains tickets, results and reconnecting.
