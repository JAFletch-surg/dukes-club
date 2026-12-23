---
title: News Banner
parent: Admin Guide
nav_order: 9
---

# News Banner

The news banner is a strip at the top of the members' area for promoting new features, news, courses
and events. It shows on every members' page except Messages. Admins and editors manage it from
**Admin → News Banner**.

## Adding a banner

1. Click **New Banner** and choose a label.
2. Write a short headline, and a sentence of detail if it needs one. The preview shows the result.
3. Add a link if there is somewhere to send people. Use a full web address, or a page on this site
   such as `/members/videos`.
4. Set the first and last day. Both are included. With no last day it stays up until you switch it
   off.

Use the switch in the list to take a banner down or put it back up.

## What members see

If several banners are live, members see the one with the most recent first day and can step through
the rest. Once a member closes a banner it stays closed in that browser, even if you edit it. To put
something in front of everyone again, create a new banner.

## Setup

Run `supabase/create-member-banners.sql` in the Supabase SQL editor. Until then no banner shows.
