# Bot fleet

React console for a local fleet of bots. Run it from Cursor and open it in
your browser. Playwright covers the management flows.

## Run in Cursor

Install once from the repository root:

```bash
npm run fleet:install
```

Start the app:

```bash
npm run dev
```

Open [http://127.0.0.1:5173](http://127.0.0.1:5173). In Cursor, run
**Simple Browser: Show** and enter that address.

The fleet is stored in this browser. A refresh keeps your bots.

## Test with Playwright

```bash
npm test
```

That starts the same dev server and runs the browser tests.
