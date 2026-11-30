import { createBareServer } from '@tomphttp/bare-server-node';
import { mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { createServer } from 'node:http';
import { join } from 'node:path';
import proxy from 'express-http-proxy';
import express from 'express';
import createRammerhead from 'rammerhead/src/server/index.js';
import { websitePath } from 'website';

if (process.env.VERCEL) {
	const require = createRequire(import.meta.url);
	const rammerheadConfig = require('rammerhead/src/config.js');
	const sessionDirectory = '/tmp/rammerhead-sessions';

	mkdirSync(sessionDirectory, { recursive: true });
	rammerheadConfig.diskJsCachePath = null;
	rammerheadConfig.fileCacheSessionConfig = {
		...rammerheadConfig.fileCacheSessionConfig,
		saveDirectory: sessionDirectory,
		staleCleanupOptions: null,
	};
}

const rh = createRammerhead();

const rammerheadScopes = [
	'/rammerhead.js',
	'/hammerhead.js',
	'/transport-worker.js',
	'/task.js',
	'/iframe-task.js',
	'/worker-hammerhead.js',
	'/messaging',
	'/sessionexists',
	'/deletesession',
	'/newsession',
	'/editsession',
	'/needpassword',
	'/syncLocalStorage',
	'/api/shuffleDict',
];

const rammerheadSession = /^\/[a-z0-9]{32}/;
const app = express();

app.use(
	'/api/db',
	proxy('https://holyubofficial.net/', {
		proxyReqPathResolver: (req) => `/db/${req.url}`,
	})
);

app.use(
	'/cdn',
	proxy('https://holyubofficial.net/', {
		proxyReqPathResolver: (req) => `/cdn/${req.url}`,
	})
);

app.use(express.static(websitePath, { fallthrough: false }));

app.use((error, req, res, next) => {
	if (error.statusCode === 404)
		return res.sendFile(join(websitePath, '404.html'));

	next(error);
});

const server = createServer();
const bare = createBareServer('/api/bare/');

server.on('request', (req, res) => {
	if (bare.shouldRoute(req)) {
		bare.routeRequest(req, res);
	} else if (shouldRouteRh(req)) {
		routeRhRequest(req, res);
	} else {
		app(req, res);
	}
});

server.on('upgrade', (req, socket, head) => {
	if (bare.shouldRoute(req)) {
		bare.routeUpgrade(req, socket, head);
	} else if (shouldRouteRh(req)) {
		routeRhUpgrade(req, socket, head);
	} else {
		socket.end();
	}
});

export default server;

function shouldRouteRh(req) {
	const url = new URL(req.url, 'http://0.0.0.0');
	return (
		rammerheadScopes.includes(url.pathname) ||
		rammerheadSession.test(url.pathname)
	);
}

function routeRhRequest(req, res) {
	rh.emit('request', req, res);
}

function routeRhUpgrade(req, socket, head) {
	rh.emit('upgrade', req, socket, head);
}
