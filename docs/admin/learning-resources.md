---
title: Learning Resources
parent: Admin Guide
nav_order: 9
---

# Learning Resources

The [learning resources library](../user-guide/learning-resources.md) holds revision notes and
teaching materials written by members. Any approved member can contribute, but nothing appears until
an admin or editor approves it. Manage it from **Admin → Learning Resources**. The number in the menu
is how many submissions are waiting.

## Approving a submission

Admins and editors get an email when something is submitted.

1. Under **Awaiting approval**, press **Review**. The submission opens as members would see it.
2. Read it, and check that nothing in the text, images, scans or videos could identify a patient.
3. Choose what to do:
   * **Approve and publish** puts it in the library.
   * **Edit** lets you correct it first. The member is still shown as the author.
   * **Send back** asks the author for changes. Say what is needed, and they can edit and submit it
     again.

The author is emailed when it is published or sent back.

If the author changes a submission while you have it open, approval is refused. Reload the page and
read the new version.

## Edits to published pages

Members can suggest edits to any published page. These arrive in the same list, marked
**Suggested edit**, with the changes shown at the top. The published page stays as it is until you
approve the edit. The original author stays credited, and the page shows who last updated it.

To correct a page yourself, open it, press **Suggest an edit**, make the change and press
**Publish now**.

The text an edit replaces is kept under **Earlier versions**. Open one and press **Restore this
version** to go back to it.

## Managing the library

Under **Published**:

* The star features a resource at the top of the library.
* The archive button takes a resource down. Find it under **Taken down** to put it back or delete it.

Deleting is permanent and also removes the resource's files and earlier versions.

## Setup

1. Run `supabase/create-learning-resources.sql` in the Supabase SQL editor **before** deploying. It
   creates the table, the access rules and the private `learning` storage bucket. It is safe to run
   again.
2. Files can be up to 100 MB each. Supabase also has a limit for the whole project, which is often
   50 MB. If larger files are refused, raise it in the Supabase storage settings.

To add or rename a topic, change `LEARNING_TOPICS` in `lib/learning.ts` and the list of topics in the
SQL file.
