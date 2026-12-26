# UI parity ledger

Generated from the repo by parsing the JSX (2026-12-14). Every control listed exists today and must exist after the redesign with the same behaviour. Tick each box in the redesign PR for its page. Dynamic labels show their static part (… = dynamic). Pages with almost nothing listed are "coming soon" placeholders.
Total items: 546.

## Moved in the redesign (step 1)

- Dashboard "Quick actions" cards: New AI chat, Generate script, Create image and Create thumbnail are the page icons; Create project and Upload file are buttons under "Continue where you left off". All six are also commands.
- `command-palette.tsx` is now `command-bar.tsx`: same actions and pages, plus projects and files by name.
- Sidebar links to the studios and AI Memory are the page icons. Billing and Sign out are in the profile menu. The old sidebar "Sign out" only opened the login page without signing out; the profile menu's one really signs out.

## Moved in the redesign (step 2: every page, studios, chat)

- **Studios:** options are in the left panel. Language, Creativity, 3 options and (Image) Reference image are under "More options". Export sits in the editor, where there is something to export.
- **Script Studio:** the platform list keeps its hook, tone, caption, call to action, shapes and output rows; content type and duration were repeats of the options. The grip icon next to each section did nothing and is gone.
- **Image and Thumbnail Studio:** Regenerate was repeated on every card although it always remade all of them; it is now one button above the results. Editing is in three tabs. Thumbnail Crop and Resize are visible choices instead of pop-ups. "Use as project asset" is now "Add to project".
- **AI Chat:** Export, Clear and Delete are in the panel under "This chat". Rename and pin stay in each chat's menu.
- **Files:** the second empty box and its extra Upload button are gone; the drop area says the same. **Content Planner:** "No content" is no longer printed in every empty day.

## Moved in the redesign (steps 5 to 7: remaining pages)

- **Project page:** quick actions moved to the top of Overview. The three number boxes are now a list that opens the matching tab. Overview also shows the latest activity. Share still does nothing and now says "Soon".
- **Files:** the card's picture is larger; select and the menu sit on the picture. On a phone, Favourites is a star button.
- **Content Planner on a phone:** Month shows dots, and tapping a day opens the Day view. Week is a list of days. Dragging still works on larger screens; on a phone, use Edit to change a date.
- **Library:** the four sections sit two by two on a laptop.
- **Agents:** the raw details of each step are folded under "Details"; they stay open when the agent asks for approval.
- **Landing:** same words and links; sections are closer together and fill the width.

## Changed with the owner's yes (2026-12-24)

- **Image Studio:** the Negative prompt box is removed; it was never sent to the AI. Colour sliders now change the exported file.
- **Thumbnail Studio:** the text overlay and the chosen crop are now in the exported file.
- **AI Memory:** the map (it replaced the first tree drawing), search, list view and editing are new. "Add a note" is in the left panel, on a phone behind the "Add note" button. Adding and deleting work as before.
- **Privacy page and cookie notice:** say that the side panel choice is remembered too.

## `src/routes/__root.tsx`

- **Links** (1): [ ] Go home

## `src/routes/_app.agents.tsx`

- **Sections** (1): [x] Agents
- **Inputs** (1): [x] (Agent goal)
- **aria-labels** (1): [x] Agent goal
- **Placeholders** (1): [x] e.g. Find what I wrote about thumbnails and remember my preferred style.
- **Buttons** (3): [x] (Button); [x] Approve; [x] Reject
- **Empty states** (1): [x] No runs yet

## `src/routes/_app.ai-memory.tsx`

- **Sections** (1): [x] AI Memory
- **Inputs** (1): [x] (New memory)
- **aria-labels** (2): [x] New memory; [x] Delete memory
- **Placeholders** (1): [x] e.g. My channel is about budget travel. I prefer a casual, funny tone.
- **Buttons** (2): [x] (Button); [x] (Delete memory)
- **Empty states** (1): [x] No memories yet

## `src/routes/_app.ai-usage.tsx`

- **Sections** (3): [x] AI Usage & Credits; [x] Clear filter click a feature to filter the log below By feature; [x] View all ( ) Generation history
- **Buttons** (3): [x] Billing; [x] View plans; [x] View all ( )
- **Links** (2): [x] Billing; [x] View plans
- **Dialogs** (1): [x] (SheetTitle)

## `src/routes/_app.analytics.tsx`

- Built 2026-12-24, see "Changed on the owner's 10 points".

## `src/routes/_app.automation.tsx`

- **Sections** (1): [ ] Automation
- **Empty states** (1): [ ] Not available yet

## `src/routes/_app.billing.tsx`

- **Sections** (5): [x] Billing & Plans; [x] Current plan; [x] Plans; [x] Plan comparison; [x] Billing & payment
- **Buttons** (3): [x] Update payment method; [x] (Button); [x] Manage billing

## `src/routes/_app.brand-kit.tsx`

- **Sections** (1): [ ] Brand Kit
- **Empty states** (1): [ ] Not available yet

## `src/routes/_app.chat.tsx`

- **Buttons** (10): [x] New chat; [x] (Close chat list); [x] (More options for …); [x] (Open chat list); [x] (Chat options); [x] (Attach files); [x] Stop; [x] Send; [x] Cancel; [x] Save
- **aria-labels** (6): [x] Close chat list; [x] More options for …; [x] Open chat list; [x] Chat options; [x] Remove …; [x] Attach files
- **Inputs** (3): [x] (Search chats); [x] (Ask CreatorOS anything…); [x] (Input)
- **Placeholders** (2): [x] Search chats; [x] Ask CreatorOS anything…
- **Menu items** (6): [x] Rename; [x] Unpin Pin; [x] Delete; [x] Export conversation; [x] Clear messages; [x] Delete chat
- **Empty states** (1): [x] Start a new conversation
- **Links** (1): [x] (a)
- **For every plan since 2026-12-24:** file attachments
- **Selects** (1): [x] (SelectTrigger)
- **Dialogs** (3): [x] Rename chat; [x] Delete this chat?; [x] Clear all messages?

## `src/routes/_app.content-planner.tsx`

- **Dialogs** (1): [x] (DialogTitle)
- **Labels** (5): [x] Title; [x] Platform; [x] Project; [x] Stage; [x] Date
- **Inputs** (2): [x] (e.g. Behind the scenes reel); [x] (Input)
- **Placeholders** (4): [x] e.g. Behind the scenes reel; [x] Platform; [x] Project; [x] Stage
- **Buttons** (5): [x] (Remove cover image); [x] Cancel; [x] (Button); [x] Quick create; [x] Retry
- **aria-labels** (4): [x] Remove cover image; [x] Options for …; [x] Previous …; [x] Next …
- **Selects** (1): [x] (SelectTrigger)
- **Menu items** (4): [x] Edit; [x] Duplicate; [x] Open project ( ); [x] Delete
- **Sections** (2): [x] Content Planner; [x] Content pipeline
- **Empty states** (3): [x] Couldn't load the content planner; [x] No content matches these filters; [x] Nothing scheduled for this day

## `src/routes/_app.dashboard.tsx`

- **Sections** (7): [x] Quick actions; [x] Continue where you left off; [x] View all Recent projects; [x] Usage Recent AI generations; [x] Recent activity; [x] AI credits; [x] Workspace stats
- **Links** (10): [x] (Link); [x] Start a draft; [x] View all; [x] Updated; [x] Create your first project; [x] Usage; [x] Open AI chat; [x] — ·; [x] Usage breakdown; [x] Billing
- **Buttons** (6): [x] Start a draft; [x] Create your first project; [x] (Delete … generation); [x] Open AI chat; [x] Usage breakdown; [x] Billing
- **Empty states** (3): [x] No projects yet; [x] No generations yet; [x] Nothing has happened yet
- **aria-labels** (1): [x] Delete … generation
- **Dialogs** (1): [x] Delete this generation?

## `src/routes/_app.files.tsx`

- **Buttons** (10): [x] Upload; [x] (Dismiss …); [x] Favourites; [x] Download; [x] Delete; [x] Upload files; [x] Rename; [x] Cancel; [x] Saving…; [x] (File options)
- **aria-labels** (4): [x] Dismiss …; [x] Grid view; [x] List view; [x] File options
- **Inputs** (2): [x] (Search files…); [x] (Input)
- **Placeholders** (1): [x] Search files…
- **Selects** (1): [x] (SelectTrigger)
- **Empty states** (1): [x] No files yet
- **Dialogs** (3): [x] (SheetTitle); [x] Rename file; [x] Project
- **Links** (1): [x] Open in new tab
- **Labels** (1): [x] Name
- **Menu items** (5): [x] Preview; [x] Rename; [x] (DropdownMenuItem); [x] Project; [x] Delete
- **Checkboxes** (1): [x] (Checkbox)

## `src/routes/_app.image-studio.tsx`

- **aria-labels** (2): [x] View full size; [x] Remove reference image
- **Sections** (2): [x] Image Studio; [x] Next
- **Fields** (17): [x] Prompt; [x] Exact text to overlay (optional); [x] Platform; [x] Use case; [x] Aspect ratio; [x] Style; [x] Reference image; [x] Variations; [x] Crop presets; [x] Width; [x] Height; [x] Exposure — …; [x] Contrast — …; [x] Saturation — …; [x] Warmth — …; [x] Shadows — …; [x] Highlights — …
- **Inputs** (4): [x] (Describe the image you want to generate…); [x] (e.g. SALE 50% OFF); [x] (Things to avoid — text, watermarks, extra limbs…); [x] (Input)
- **Placeholders** (3): [x] Describe the image you want to generate…; [x] e.g. SALE 50% OFF; [x] Things to avoid — text, watermarks, extra limbs…
- **Paid-locked** (3): [x] reference image upload; [x] AI upscale; [x] Remove background
- **Buttons** (6): [x] (Remove reference image); [x] (Button); [x] Regenerate; [x] Create variation; [x] Reset all; [x] Export
- **Empty states** (1): [x] No images generated yet
- **Switches** (1): [x] (Switch)
- **Sliders** (1): [x] (Slider)
- **Menu items** (1): [x] (DropdownMenuItem)

## `src/routes/_app.knowledge-base.tsx`

- **Sections** (1): [x] Knowledge Base
- **Empty states** (1): [x] No indexable files
- **Buttons** (2): [x] Go to Files; [x] (Button)
- **Links** (1): [x] Go to Files

## `src/routes/_app.library.tsx`

- **Buttons** (4): [x] (Re-edit …); [x] (Delete …); [x] View all ( ); [x] Clear all
- **aria-labels** (2): [x] Re-edit …; [x] Delete …
- **Sections** (5): [x] Library; [x] Chat; [x] Script Studio; [x] Image Studio; [x] Thumbnail Studio
- **Empty states** (4): [x] No chats yet; [x] No scripts yet; [x] No images yet; [x] No thumbnails yet
- **Dialogs** (4): [x] Delete this creation?; [x] Delete this chat?; [x] Clear all ?; [x] (SheetTitle)

## `src/routes/_app.notifications.tsx`

- **Sections** (1): [ ] Notifications
- **Empty states** (1): [ ] Not available yet

## `src/routes/_app.profile.tsx`

- **Buttons** (8): [x] Change; [x] Cancel; [x] Changing…; [x] Saving…; [x] Edit profile; [x] Uploading…; [x] Removing…; [x] Signing out…
- **Dialogs** (1): [x] Change password
- **Labels** (8): [x] Current password; [x] New password; [x] Confirm new password; [x] Full name; [x] Email; [x] Role; [x] Website; [x] Bio
- **Inputs** (8): [x] (current-password); [x] (At least 8 characters); [x] (confirm-new-password); [x] (fullname); [x] (p-email); [x] (role); [x] (site); [x] (bio)
- **Placeholders** (1): [x] At least 8 characters
- **Sections** (3): [x] Profile; [x] Profile information; [x] Security

## `src/routes/_app.projects.$projectId.tsx`

- **Buttons** (14): [x] (Open …); [x] (Unlink …); [x] (Button); [x] Back to projects; [x] Share; [x] Duplicate; [x] Settings; [x] Link existing; [x] New script; [x] New image; [x] New thumbnail; [x] New chat; [x] Delete; [x] Close
- **aria-labels** (2): [x] Open …; [x] Unlink …
- **Dialogs** (1): [x] (DialogTitle)
- **Empty states** (7): [x] Project not found; [x] No scripts linked to this project; [x] No images yet; [x] No thumbnails yet; [x] No files linked to this project; [x] No chats linked to this project; [x] Nothing has happened yet
- **Links** (6): [x] Back to projects; [x] Plan something; [x] New script; [x] New image; [x] New thumbnail; [x] New chat
- **Tabs** (8): [x] Overview; [x] Scripts; [x] Images; [x] Thumbnails; [x] Files; [x] Chats; [x] Activity; [x] Settings
- **Labels** (4): [x] Name; [x] Description; [x] Tags; [x] Visibility
- **Inputs** (2): [x] (Input); [x] (Textarea)
- **Selects** (1): [x] (SelectTrigger)

## `src/routes/_app.projects.index.tsx`

- **Sections** (2): [x] Projects; [x] Archived
- **Buttons** (6): [x] Create project; [x] Cancel; [x] (Button); [x] Retry; [x] Clear filters; [x] (Project options)
- **Dialogs** (1): [x] Create project
- **Labels** (6): [x] Name; [x] Description; [x] Cover colour; [x] Cover pattern; [x] Tags; [x] Template
- **Inputs** (4): [x] (e.g. Autumn Campaign); [x] (What is this project for?); [x] (comma, separated); [x] (Search projects or tags…)
- **Placeholders** (4): [x] e.g. Autumn Campaign; [x] What is this project for?; [x] comma, separated; [x] Search projects or tags…
- **aria-labels** (4): [x] Cover colour: …; [x] Grid view; [x] List view; [x] Project options
- **Selects** (1): [x] (SelectTrigger)
- **Menu items** (7): [x] All projects; [x] Favourites; [x] Archived; [x] Open; [x] Duplicate; [x] (DropdownMenuItem); [x] Delete
- **Empty states** (2): [x] Couldn't load your projects; [x] No projects match your search
- **Links** (2): [x] % complete; [x] (Link)

## `src/routes/_app.repurpose.tsx`

- **Sections** (1): [ ] Repurpose
- **Empty states** (1): [ ] Not available yet

## `src/routes/_app.script-studio.tsx`

- **Sections** (2): [x] Script Studio; [x] Generated options
- **Buttons** (5): [x] Export; [x] Generate; [x] (Button); [x] Change tone; [x] Regenerate section
- **Menu items** (3): [x] Markdown; [x] Plain text; [x] (DropdownMenuItem)
- **Inputs** (4): [x] (Untitled script); [x] (What is this script about?); [x] (e.g. early-stage creators); [x] (Textarea)
- **Placeholders** (3): [x] Untitled script; [x] What is this script about?; [x] e.g. early-stage creators
- **Fields** (8): [x] Topic / idea; [x] Platform; [x] Audience; [x] Content type; [x] Tone; [x] Language; [x] Creativity — …%; [x] Target duration
- **Selects** (1): [x] (SelectTrigger)
- **Sliders** (1): [x] (Slider)
- **Paid-locked** (1): [x] multi-option generate
- **Switches** (1): [x] (Switch)
- **Empty states** (1): [x] No script yet

## `src/routes/_app.settings.tsx`

- **Buttons** (12): [x] (Button); [x] Disable; [x] Enable; [x] Cancel; [x] Disabling…; [x] Starting…; [x] Verifying…; [x] Done; [x] Revoking…; [x] Delete; [x] Deleting…; [x] Reset
- **Dialogs** (5): [x] Disable two-factor authentication; [x] Enable two-factor authentication; [x] Scan this code with an authenticator app; [x] Two-factor authentication enabled; [x] Delete your account
- **Labels** (4): [x] Current password; [x] 6-digit code; [x] Type DELETE to confirm; [x] Settings form
- **Inputs** (6): [x] (twofactor-disable-password); [x] (twofactor-enable-password); [x] (123456); [x] (delete-password); [x] (delete-confirm); [x] (Input)
- **Placeholders** (1): [x] 123456
- **Sections** (1): [x] Settings
- **aria-labels** (1): [x] Settings sections
- **Switches** (1): [x] (Switch)
- **Selects** (1): [x] (SelectTrigger)

## `src/routes/_app.templates.tsx`

- **Sections** (1): [ ] Templates
- **Empty states** (1): [ ] Not available yet

## `src/routes/_app.thumbnail-studio.tsx`

- **aria-labels** (3): [x] View full size; [x] Remove reference image; [x] Position …
- **Sections** (2): [x] Thumbnail Studio; [x] Next
- **Fields** (11): [x] Topic / title; [x] Platform; [x] Aspect ratio; [x] Style; [x] Variations; [x] Reference image; [x] Text overlay; [x] Font size — …px; [x] Text position; [x] Shadows — …; [x] Highlights — …
- **Inputs** (2): [x] (e.g. I tried the $1 vs $1000 setup); [x] (Add a headline over the frame)
- **Placeholders** (2): [x] e.g. I tried the $1 vs $1000 setup; [x] Add a headline over the frame
- **Paid-locked** (2): [x] reference image upload; [x] AI upscale
- **Buttons** (8): [x] (Remove reference image); [x] (Button); [x] Regenerate variation; [x] Crop; [x] Resize; [x] Undo; [x] Redo; [x] Export
- **Sliders** (1): [x] (Slider)
- **Switches** (1): [x] (Switch)
- **Menu items** (1): [x] (DropdownMenuItem)

## `src/routes/_app.upcoming.tsx`

- **Sections** (1): [ ] Upcoming
- **Empty states** (1): [ ] Not available yet

## `src/routes/_app.video-studio.tsx`

- **Sections** (1): [ ] Video Studio
- **Empty states** (1): [ ] Not available yet

## `src/routes/accessibility.tsx`

- **Links** (1): [ ] edev351@gmail.com

## `src/routes/forgot-password.tsx`

- **Links** (1): [ ] Back to sign in
- **Labels** (1): [ ] Email
- **Inputs** (1): [ ] (you@studio.com)
- **Placeholders** (1): [ ] you@studio.com
- **Buttons** (1): [ ] Sending link…

## `src/routes/help.tsx`

- **Links** (2): [ ] edev351@gmail.com; [ ] Privacy Policy

## `src/routes/index.tsx`

- **Buttons** (1): [x] Get Started
- **Links** (2): [x] Get Started; [x] See how it works

## `src/routes/login.tsx`

- **Labels** (4): [ ] (Label); [ ] Email; [ ] Password; [ ] Keep me signed in
- **Inputs** (3): [ ] (twoFactorCode); [ ] (you@studio.com); [ ] (••••••••••)
- **Buttons** (2): [ ] Verifying…; [ ] Signing in…
- **Links** (2): [ ] Create an account; [ ] Forgot password?
- **Placeholders** (2): [ ] you@studio.com; [ ] ••••••••••
- **Checkboxes** (1): [ ] (remember)

## `src/routes/privacy.tsx`

- **Links** (1): [ ] edev351@gmail.com

## `src/routes/reset-password.tsx`

- **Links** (3): [ ] Back to sign in; [ ] Request a new link; [ ] Continue to sign in
- **Buttons** (3): [ ] Request a new link; [ ] Continue to sign in; [ ] Updating…
- **Labels** (2): [ ] New password; [ ] Confirm new password
- **Inputs** (2): [ ] (At least 8 characters); [ ] (confirm)
- **Placeholders** (1): [ ] At least 8 characters

## `src/routes/signup.tsx`

- **Links** (3): [ ] Sign in; [ ] Terms of Service; [ ] Privacy Policy
- **Labels** (4): [ ] Full name; [ ] Email; [ ] Password; [ ] Confirm password
- **Inputs** (4): [ ] (Jenny Rosen); [ ] (you@studio.com); [ ] (At least 8 characters); [ ] (confirm)
- **Placeholders** (3): [ ] Jenny Rosen; [ ] you@studio.com; [ ] At least 8 characters
- **Checkboxes** (1): [ ] (I agree to the Terms of Service and Privacy Policy.)
- **aria-labels** (1): [ ] I agree to the Terms of Service and Privacy Policy.
- **Buttons** (1): [ ] Creating account…

## `src/routes/terms.tsx`

- **Links** (1): [ ] edev351@gmail.com

## `src/components/app/app-sidebar.tsx`

- **Links** (3): [x] (CreatorOS AI — Dashboard); [x] (Link); [x] Sign out
- **aria-labels** (4): [x] CreatorOS AI — Dashboard; [x] Primary; [x] Expand sidebar; [x] Collapse sidebar

## `src/components/app/command-palette.tsx`

- **Dialogs** (1): [x] Command palette
- **Placeholders** (1): [x] Search projects, chats, files or jump to…
- **Menu items** (7): [x] Create project P; [x] Start a new AI chat; [x] Generate a script; [x] Create a thumbnail; [x] Create an image; [x] Upload a file; [x] later phase

## `src/components/app/feedback-dialog.tsx`

- **Buttons** (2): [ ] (Send feedback); [ ] (Button)
- **aria-labels** (1): [ ] Send feedback
- **Dialogs** (1): [ ] Send feedback
- **Inputs** (1): [ ] (What happened, or what would help?)
- **Placeholders** (1): [ ] What happened, or what would help?

## `src/components/app/home-command-bar.tsx`

- **aria-labels** (2): [ ] Tell CreatorOS what you want to do; [ ] Suggestions
- **Placeholders** (1): [ ] Tell CreatorOS what to do…

## `src/components/app/image-lightbox.tsx`

- **Dialogs** (1): [ ] Full-size preview

## `src/components/app/studio-kit.tsx`

- **Labels** (1): [ ] (Label)

## `src/components/app/topbar.tsx`

- **aria-labels** (5): [x] Open navigation; [x] Breadcrumb; [x] Search; [x] Notifications; [x] Account menu
- **Links** (4): [x] Notification preferences →; [x] Profile; [x] Settings; [x] Help &amp; FAQ
- **Menu items** (4): [x] Profile; [x] Settings; [x] Help &amp; FAQ; [x] Sign out

## `src/components/cookie-notice.tsx`

- **Links** (1): [ ] Privacy Policy
- **Buttons** (4): [ ] Customize; [ ] Reject non-essential; [ ] Accept all; [ ] Save choices

## Changed on the owner's 13 points (2026-12-24)

- **Dashboard, removed:** "Recent activity" (still on each project page), the delete button on recent AI work (still in Library), "Continue where you left off" (merged into the two recent lists), the "Billing" button (now in the left panel).
- **Home page, removed:** the "About" paragraph, "Why one workspace", the closing headline with mascots, and two of the five steps. The four tools and three steps are now one section.
- **Studios and chat:** controls a plan doesn't include are no longer drawn locked. Price lines moved to the button's hover text and Help.
- **Added:** Billing in the left panel, Settings > Personalisation, commands that fill in a studio.

## Changed on the owner's 10 points (2026-12-24)

- **Dashboard is now Home** (address still `/dashboard`). Moved to Analytics: credits left, recent projects, recent AI work. Removed: the large page icons, the belt's pause button, the plan and planner cards (both have their own pages).
- **Library:** four sections with their own "View all" sheets became one list with type buttons, search and sorting. Open, edit again, delete and delete all are kept.
- **Billing:** "Contact me about ..." became "Pre-order ...".
- **Settings:** the theme changes and saves at once, without "Save changes".
- **Added:** "Free models" under the command bar on Home.
- **Added:** the command bar also searches inside chats, scripts, files, projects, the planner and AI Memory. "Ask AI" now stays in the list when something was found.

## Changed for new users (2026-12-25, approved as "fix them all")

- **Removed:** Settings > Notifications with its switches, and the "Notification preferences" link under the bell.
- **Not shown until the app can send email:** the email sign-up form, the password reset form, changing the email address. The code is kept behind `EMAIL_DELIVERY_ENABLED`.
- **Not shown to people who only use Google:** two-factor setup (it needs a password).
- **Added:** "New script" in Script Studio, "Draft / Full size" and "Make full size" in Thumbnail Studio, the "You've been signed out" window.

## Changed in the audit (2026-12-25)

- **Agents:** steps show plain sentences instead of raw data; the answer is shown once.
- **Studios:** "You're in line" appears only when the AI is really busy.
- **Removed with the owner's yes:** the empty Notifications and Upcoming pages. Nothing linked to them.

## Changed for the law (2026-12-25)

- **Added:** "Cookie choices" in the public footer and Settings > Account; "Print AI-generated on it" beside Export in Image and Thumbnail Studio (on by default); the notice under "Continue with Google" on the sign-in page.
- **Changed:** "Accept all" looks like "Reject non-essential". The line under prompt boxes also names our AI providers.
- **Added:** the age question before the app opens (once per account); "Was this picture made here?" on the Help page; a last line in downloaded scripts and chats.
- Nothing was removed.
