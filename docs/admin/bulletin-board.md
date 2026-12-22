---
title: Bulletin Board
parent: Admin Guide
nav_order: 8
---

# Bulletin Board

The [community bulletin board](../user-guide/member-portal.md#bulletin-board) carries notices for
members. Only approved members can see it, and only admins and editors can post. Manage it from
**Admin → Bulletin Board**.

| Category | Use it for |
| --- | --- |
| Event / Course | External events and courses, including paid ones. Dukes' Club events belong in [Events](events.md) |
| Survey | Surveys members are invited to complete |
| Research | Studies and collaboratives looking for collaborators |
| Job | Posts such as research fellowships, direct from the employer. No recruitment agency adverts |

## Posting a notice

1. Click **New Notice** and choose a category. The form changes to suit it.
2. Fill in the details. A notice needs a title, a description or card summary, and either a web link
   or a contact email. Events also need a start date.
3. **Pin to board** publishes it straight away. **Save draft** keeps it for later.

Tick **Feature at the top of the board** to keep a notice above the rest.

For events, **Also show on the events calendar** adds the title, dates and web link to the calendar.
The calendar is public, so logged-out visitors see those. Later edits to the notice update the
calendar too.

## When notices come down

* Events come down after their last day.
* Everything else comes down after its closing date, or after 60 days if it has none.

Use the archive button to take one down early, which also removes it from the calendar. Expired and
archived notices are kept under **Taken down**. To post one again, edit it, correct any dates and
press **Pin to board**. A re-posted archived notice counts as new, so it goes in the next round-up
email again. Editing a notice that is still up does not.

## In the round-up email

New notices appear under **From the bulletin board**, up to four at a time. Choose and order them in
[Round-Up Email](digest.md). Expired notices are always left out, even if chosen.

## Setup

Run `supabase/create-bulletin-board.sql` in the Supabase SQL editor **before** deploying. The
round-up email and the email preference pages also depend on it.
