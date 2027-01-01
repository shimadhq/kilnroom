# Kilnroom

Class booking for a pottery studio. Every class is a gallery wall, and every place on it is a pot: glazed when taken, pale when free.

![Kilnroom front page with pots on a gallery wall and the next open class](docs/home.png)

Self-initiated project by [shima dev](https://github.com/shimadhq). The studio, people and prices are invented.

## Try it

Press **Try the demo** on the front page. You get a private copy of the studio for 24 hours and can switch between a student and the studio office. No sign-up.

## What it does

**Students** book a place, join a waiting list, move up by themselves when someone cancels, and get a message when that happens.

**The studio** sees each day's lists, marks attendance, adds people at the door, changes the number of places, cancels a class, and runs a weekly timetable that fills the calendar four weeks ahead.

![The studio office with the list for one class](docs/office.png)

## Stack

Next.js 16 (App Router, server actions), React 19, TypeScript, PostgreSQL, Drizzle ORM, Zod and Vitest. The styles and pot drawings are plain CSS and SVG.

## Run it

You need Node 20.19+ or 22.12+ and a PostgreSQL database.

```bash
npm install
cp .env.example .env     # then set DATABASE_URL
npm run db:setup         # creates the tables and the example studio
npm run dev
```

Tests need a second database whose name ends in `_test`, because they delete data:

```bash
TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/kilnroom_test npm test
```

## Deploy on Vercel

1. Make a free PostgreSQL database, for example on Neon, and copy its connection string.
2. Import this repository in Vercel and add `DATABASE_URL` as an environment variable. Add `STAFF_EMAIL` and `STAFF_PASSWORD` too if you want a login for the real studio.
3. Deploy. Vercel runs the `vercel-build` script, which updates the database and then builds the site.

## How the hard parts work

**The last place is sold once.** Each change to a class locks its row in the database first, then counts places inside the same transaction. A test sends 30 bookings at the same moment to a class with 8 places and expects 8 booked and 22 waiting.

**The waiting list is fair.** Booking numbers are handed out while the class is locked, so they are also the order of the list. Cancelling and moving the next person up is one transaction.

**One visitor cannot see another's data.** Every query is limited to one studio. Each demo is a separate studio, deleted after a day.

**Clock times survive summer time.** A class at 18:30 stays at 18:30 on the studio wall when the clocks change.

**Accounts.** Passwords are hashed with scrypt. Login cookies are random, stored only as a hash, and cannot be read by scripts. Repeated wrong passwords are slowed down.

| Part | File |
|---|---|
| Tables | `src/db/schema.ts` |
| Booking, waiting list, cancelling | `src/lib/bookings.ts` |
| Weekly timetable | `src/lib/schedule.ts` |
| Server actions and input checks | `src/app/actions.ts` |
| Tests | `src/lib/lib.test.ts` |

## Limits

There is no online payment, email or password reset yet. Messages appear on the student's page.

## License

MIT for the code. Hanken Grotesk is under the SIL Open Font License.
