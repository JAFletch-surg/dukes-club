---
title: Round-Up Email
parent: Admin Guide
nav_order: 7
---

# Round-Up Email

The round-up is the members' newsletter. It carries **items you write yourself**, along with
**upcoming events**, **newly published news and blog posts**, **bulletin board notices** and **new
videos**, in whatever order you choose. It is managed from **Admin → Round-Up Email**.

Members choose their own frequency and what the email covers, so a single run sends different
content to different people.

## How the schedule works

A cron job runs the digest every day. Each run only emails members whose own cadence has come
round, so fortnightly and monthly subscribers are simply skipped on the runs in between:

| Member's setting | Receives the round-up |
| --- | --- |
| Weekly | Every run |
| Fortnightly | Every other run |
| Monthly | Every fourth run (28 days) |
| Never | Not at all |

Runs happen **every morning at 08:00 UTC** — 9am during British Summer Time, 8am in
winter. The exact minute varies: on Vercel's Hobby plan the job may be triggered at any point
within that hour, so a digest arriving at 08:47 is normal and not a fault.

### The daily limit

Resend's free tier allows 100 emails a day across everything the site sends, so the round-up takes
at most **80 per day** (UTC), leaving room for booking confirmations, password resets and the like.
When more members are due than that, the 80 who have waited longest go first and the rest are held
over to the next day's run. A large list therefore goes out in groups of 80 over consecutive days.

Nobody receives the round-up twice: a member only becomes due again a full cadence after their
last successful send, and anyone sent a digest in the last 20 hours is skipped regardless. A
held-over member's news and videos are still counted from their own last digest, so arriving a day
later loses nothing. After the first week each member settles on their own send day, so roughly the
same group goes out each day of the week.

The limit counts every round-up sent that day, including **Send now** from the admin page, so
pressing it after the morning run only sends whatever allowance is left. Set
`DIGEST_DAILY_LIMIT` to change the figure (for example after upgrading the Resend plan). If more
than 7 × 80 = 560 weekly subscribers are due, the backlog will grow; raise the limit or the plan
before that point.

Two rules keep the email from becoming noise:

* **Nobody is sent an empty digest.** If a member has no upcoming events, no new item from you and
  nothing published since their last round-up, the run skips them and their window stays open, so that content still
  reaches them next time rather than being lost.
* **News and videos are windowed, events are forward-looking.** The news, bulletin board and video sections only
  contain items published
  since that member's last digest. The events section shows the next few events coming up — further
  ahead for less frequent subscribers, so a monthly reader still sees things in time to book.

A member who has never received a digest (or who has been dormant for months) gets at most the last
60 days of news, not the whole archive.

## The admin page

### What goes in the round-up

This panel is the running order. It lists the four sections (events, news, bulletin board, videos)
and every item you have written, and the email follows it from top to bottom. Use the arrows to move
anything anywhere: a message from the president above the events, a sponsor between the news and the
videos. Changes save as you make them and apply from the next email sent.

A section with nothing in it for a particular member is left out of their email.

The **subject line** comes from whatever is first in that member's email, so putting an item at the
top also puts its heading in the subject. Items set to appear every time are passed over for this,
so a standing sponsor notice never becomes the subject.

### Writing your own items

Press **Write an item**. Give it a heading, then write underneath. The toolbar adds:

| Button | What it does |
| --- | --- |
| Heading, Subheading, bold, italic, lists, quote, line | Ordinary formatting. Text pasted from Word or a web page keeps these and drops the rest |
| **Link** | Select some text first, then give a web address, an email address, or a page here such as `/events` |
| **Picture** | Upload one, or drop or paste it into the text. Large photos are shrunk for you. Fill in the description: some email apps hide pictures until the reader allows them |
| **Video** | Paste a YouTube or Vimeo link, or the address of a video in our library |
| **Button** | A large gold button, such as *Book your place* |
| **File** | A PDF or other document of up to 10 MB, shown as a download link |

**Videos open in a browser.** Email apps cannot play video, so the email shows a still picture with a
*Watch* bar that opens it. Library videos ask the member to sign in, as usual.

**Files and pictures are public.** Anyone with the address can open them without signing in, so do not
attach anything confidential.

**Preview**, at the top of the window, shows the item as it will look in the email. **Save draft**
keeps it for later; **Add to round-up** puts it at the top of the running order, ready to go.

#### Once, or every time

* **Once** — each member gets it in their next round-up and not again. Use this for news and
  announcements.
* **Every time** — it is in every round-up while it runs. Use this for a sponsor or a standing notice.
  It never causes an email to be sent on its own.

#### First and last day

The round-up has no single issue day: each member has their own (see
[above](#how-the-schedule-works)), so an item reaches people over a week, not all at once.

* **First day** — leave it as today, or pick a later day to schedule the item.
* **Last day** — optional. Members whose round-up falls after it will not get the item. Allow a full
  week for weekly readers and four weeks for monthly ones.

With no last day, a *Once* item finishes by itself after 5 weeks, when even monthly readers have had
it. An *Every time* item runs until you take it down.

A member's first ever round-up looks back one week (two or four for fortnightly and monthly
readers), so somebody who has just joined is not sent older *Once* items.

#### Changing, repeating and removing

* **Editing** a live item changes it for members who have not had it yet. It cannot change emails
  already sent, and does not send the item again.
* **To send it again**, move its first day later. Everyone gets it once more from that day.
* **Take down to drafts** stops it and keeps it. **Delete** removes it for good.

Drafts and finished items are listed underneath the running order.

### Choosing what leads a section

By default each section fills itself: upcoming events by date, and news and videos by whatever has
been published since each member last heard from you. That is fine most weeks, but it makes the
choice arbitrary when a batch of content lands at once — syncing twenty videos means the "newest
three" are whichever three happen to be newest, not the three worth watching.

Open a section in the running order to have the final say. Each one has two parts:

**In the next round-up** — the items you have chosen, in the order you want them. Use **Add** to
pick one (with a search box for when the library is large), the arrows to order them, and **✕** to
remove one. Leave it empty and the section behaves exactly as it always has.

**Fill the remaining slots automatically** — whether the leftover slots top up by date beneath your
choices.

Between them these cover the three cases you will actually want:

| Chosen | Auto-fill | What is sent |
| --- | --- | --- |
| Nothing | On | Fully automatic — the default |
| A few items | On | Your items lead, the rest fills by date |
| A few items | Off | Exactly your items, nothing else |

That last row is the override: choose three videos, switch auto-fill off, and those three are what
goes out.

#### Two things worth knowing

**Chosen items ignore the "already seen" rule.** Normally a member is only sent news and videos
published since their last round-up, so nobody receives the same thing twice. An item you choose is
sent to *every* member of that section regardless — that is what makes it an override rather than a
hint. It also means a choice you forget to remove keeps going out in every issue, so clear the list
once an item has had its moment. The panel shows a reminder whenever a section has chosen items.

**A member's own preferences still win.** Someone who has switched a section off will not receive
it, however you have curated it, and a member who has narrowed news to particular categories will
only see chosen posts in those categories. Overriding those would break a promise made to the
member.

Choosing an item also lifts it out of the usual date limits — you can feature a video from six
months ago, or an event further ahead than the section would normally reach.

### Preview and sending

**Preview** renders the email as it would go out right now, against live content, to a member who has
everything switched on. Switch between the weekly, fortnightly and monthly views to see what each
group would receive. If there is nothing to send, the preview says so instead of showing an empty
template.

**As sent on** moves the preview to a later day, so you can check an item you have scheduled. It can
only use what is on the site now, so anything published in between will be missing.

Three actions:

* **Send a test to me** — sends one sample digest, as of the preview date, to your own address. Look
  at it on a phone as well as a computer before a big announcement. Changes nothing; no member's
  schedule is affected.
* **Check who's due** — a dry run. Reports how many members would be emailed and what each would
  get, without sending anything.
* **Send now to everyone due** — runs the digest immediately, up to whatever is left of today's
  daily limit. Members who are not due, and members with nothing new, are still skipped; anyone
  over the limit goes out on the next day's run.

**Recent Sends** logs every attempt, including failures and skips, so you can confirm a run went out
and see anything that bounced.

## What members control

Members set their own preferences in two places, both of which write to the same settings:

* **Members' area → My Profile → Email Updates**
* The **Choose what you hear about** link in the footer of every round-up, which works without
  signing in

They can pick a frequency (including *Never*), switch club announcements (the items you write),
events, news, the bulletin board and videos on or off individually, and narrow the news section to particular categories. Every email also carries a
one-click unsubscribe that Gmail and Outlook surface as a native button.

Account emails — booking confirmations, certificates, password resets — are not affected by any of
these settings and are always sent.

## Moving from another newsletter service

Before you cancel it, check three things:

* **Who is on the old list.** The round-up goes only to approved members of this site. Anyone on the
  old list who has no account here will stop hearing from you unless they join.
* **Who had unsubscribed.** Existing members are subscribed here by default. If someone opted out
  of the old newsletter, set their `frequency` to `never` in the `digest_preferences` table in
  Supabase; the admin panel has no screen for this.
* **Timing.** Weekly readers get a new item over the following seven days, each on their own day, and
  no more than 80 people a day. The admin page has no way to send one message to everybody at the same
  moment, so do not rely on the round-up for anything urgent.

The site does not record who opens an email or clicks a link in it.

## Setup

Run these in the Supabase SQL editor, in order:

1. `supabase/create-digest-preferences.sql` — creates the `digest_preferences` and `digest_sends`
   tables, subscribes every existing member at the default weekly cadence, and adds a trigger so new
   registrations are subscribed automatically.
2. `supabase/add-digest-videos-and-ranking.sql` — adds the videos section and the `digest_rank`
   column that records which items you have chosen.
3. `supabase/add-digest-curation.sql` — adds `digest_settings`, which holds the per-section
   auto-fill switches.
4. `supabase/create-bulletin-board.sql` — creates the bulletin board and adds its section to the
   email. Run it before deploying the code that uses it, or the round-up cannot be sent.
5. `supabase/add-digest-custom-items.sql` — adds the items you write, the running order and the
   *Club announcements* preference. This one must also be run before deploying the code that uses it.
   Members start with announcements on, except anyone who had already switched every section off.

The schedule itself lives in `vercel.json` (`0 8 * * *` — daily at 08:00 UTC). It needs to run
daily for held-over members to go out the next day; each member's cadence is worked out from when
they last received a digest rather than from the cron schedule.

Requires `RESEND_API_KEY`, `NEXT_PUBLIC_SITE_URL`, `SUPABASE_SERVICE_ROLE_KEY` and `CRON_SECRET`
to be set. See the README for the full list.
