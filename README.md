# College visit feedback

- Student form: `/`
- Vice Principal view: `/admin` (password)
- QR code poster: `/poster`
- College name, departments, works and offices: edit `public/config.js`

## Run on your computer
Needs Node 20+ and a PostgreSQL database.

    npm install
    DATABASE_URL=postgres://... ADMIN_PASSWORD=choose-a-strong-one npm start

The table is created automatically on first use.

## Put it online (Vercel)
Set `DATABASE_URL` (from Neon or Supabase, pooled connection) and `ADMIN_PASSWORD`
in the project settings, then deploy. Optional: `SITE_URL` fixes the address in the QR code.

## Test
`DATABASE_URL` must point to an empty test database: **the test deletes the feedback table.**

    DATABASE_URL=postgres://.../test_db npm test
