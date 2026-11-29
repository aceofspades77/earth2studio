# Worker fleet

React console for the Earth2Studio GPU and CPU workers. Run it from Cursor
and open it in your browser. Playwright covers registration, heartbeats, and
job assignment.

## Run in Cursor

Install once from the repository root:

```bash
npm run fleet:install
```

Start the fleet API and the console:

```bash
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). In Cursor, run
**Simple Browser: Show** and enter that address.

The page talks to the fleet API at
[http://127.0.0.1:8010/v1/fleet](http://127.0.0.1:8010/v1/fleet).
That API listens only on this machine. It is not mounted on the inference
server. Restarting `npm run dev` restores the sample workers.

## Test with Playwright

```bash
npm test
```

That starts the API and the console, then runs the browser tests.
