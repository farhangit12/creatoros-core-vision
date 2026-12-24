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

## Changed with the owner's yes (2026-12-24)

- **Image Studio:** the Negative prompt box is removed; it was never sent to the AI. Colour sliders now change the exported file.
- **Thumbnail Studio:** the text overlay and the chosen crop are now in the exported file.
- **AI Memory:** tree view, list view, and editing a memory are new. Adding and deleting work as before.
- **Privacy page and cookie notice:** say that the side panel choice is remembered too.

## `src/routes/__root.tsx`
- **Links** (1): [ ] Go home

## `src/routes/_app.agents.tsx`
- **Sections** (1): [ ] Agents
- **Inputs** (1): [ ] (Agent goal)
- **aria-labels** (1): [ ] Agent goal
- **Placeholders** (1): [ ] e.g. Find what I wrote about thumbnails and remember my preferred style.
- **Buttons** (3): [ ] (Button); [ ] Approve; [ ] Reject
- **Empty states** (1): [ ] No runs yet

## `src/routes/_app.ai-memory.tsx`
- **Sections** (1): [x] AI Memory
- **Inputs** (1): [x] (New memory)
- **aria-labels** (2): [x] New memory; [x] Delete memory
- **Placeholders** (1): [x] e.g. My channel is about budget travel. I prefer a casual, funny tone.
- **Buttons** (2): [x] (Button); [x] (Delete memory)
- **Empty states** (1): [x] No memories yet

## `src/routes/_app.ai-usage.tsx`
- **Sections** (3): [ ] AI Usage & Credits; [ ] Clear filter click a feature to filter the log below By feature; [ ] View all ( ) Generation history
- **Buttons** (3): [ ] Billing; [ ] View plans; [ ] View all ( )
- **Links** (2): [ ] Billing; [ ] View plans
- **Dialogs** (1): [ ] (SheetTitle)

## `src/routes/_app.analytics.tsx`
- **Sections** (1): [ ] Analytics
- **Empty states** (1): [ ] Not available yet

## `src/routes/_app.automation.tsx`
- **Sections** (1): [ ] Automation
- **Empty states** (1): [ ] Not available yet

## `src/routes/_app.billing.tsx`
- **Sections** (5): [ ] Billing & Plans; [ ] Current plan; [ ] Plans; [ ] Plan comparison; [ ] Billing & payment
- **Buttons** (3): [ ] Update payment method; [ ] (Button); [ ] Manage billing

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
- **Paid-locked** (1): [x] file attachments
- **Selects** (1): [x] (SelectTrigger)
- **Dialogs** (3): [x] Rename chat; [x] Delete this chat?; [x] Clear all messages?

## `src/routes/_app.content-planner.tsx`
- **Dialogs** (1): [ ] (DialogTitle)
- **Labels** (5): [ ] Title; [ ] Platform; [ ] Project; [ ] Stage; [ ] Date
- **Inputs** (2): [ ] (e.g. Behind the scenes reel); [ ] (Input)
- **Placeholders** (4): [ ] e.g. Behind the scenes reel; [ ] Platform; [ ] Project; [ ] Stage
- **Buttons** (5): [ ] (Remove cover image); [ ] Cancel; [ ] (Button); [ ] Quick create; [ ] Retry
- **aria-labels** (4): [ ] Remove cover image; [ ] Options for …; [ ] Previous …; [ ] Next …
- **Selects** (1): [ ] (SelectTrigger)
- **Menu items** (4): [ ] Edit; [ ] Duplicate; [ ] Open project ( ); [ ] Delete
- **Sections** (2): [ ] Content Planner; [ ] Content pipeline
- **Empty states** (3): [ ] Couldn't load the content planner; [ ] No content matches these filters; [ ] Nothing scheduled for this day

## `src/routes/_app.dashboard.tsx`
- **Sections** (7): [x] Quick actions; [x] Continue where you left off; [x] View all Recent projects; [x] Usage Recent AI generations; [x] Recent activity; [x] AI credits; [x] Workspace stats
- **Links** (10): [x] (Link); [x] Start a draft; [x] View all; [x] Updated; [x] Create your first project; [x] Usage; [x] Open AI chat; [x] — ·; [x] Usage breakdown; [x] Billing
- **Buttons** (6): [x] Start a draft; [x] Create your first project; [x] (Delete … generation); [x] Open AI chat; [x] Usage breakdown; [x] Billing
- **Empty states** (3): [x] No projects yet; [x] No generations yet; [x] Nothing has happened yet
- **aria-labels** (1): [x] Delete … generation
- **Dialogs** (1): [x] Delete this generation?

## `src/routes/_app.files.tsx`
- **Buttons** (10): [ ] Upload; [ ] (Dismiss …); [ ] Favourites; [ ] Download; [ ] Delete; [ ] Upload files; [ ] Rename; [ ] Cancel; [ ] Saving…; [ ] (File options)
- **aria-labels** (4): [ ] Dismiss …; [ ] Grid view; [ ] List view; [ ] File options
- **Inputs** (2): [ ] (Search files…); [ ] (Input)
- **Placeholders** (1): [ ] Search files…
- **Selects** (1): [ ] (SelectTrigger)
- **Empty states** (1): [ ] No files yet
- **Dialogs** (3): [ ] (SheetTitle); [ ] Rename file; [ ] Project
- **Links** (1): [ ] Open in new tab
- **Labels** (1): [ ] Name
- **Menu items** (5): [ ] Preview; [ ] Rename; [ ] (DropdownMenuItem); [ ] Project; [ ] Delete
- **Checkboxes** (1): [ ] (Checkbox)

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
- **Sections** (1): [ ] Knowledge Base
- **Empty states** (1): [ ] No indexable files
- **Buttons** (2): [ ] Go to Files; [ ] (Button)
- **Links** (1): [ ] Go to Files

## `src/routes/_app.library.tsx`
- **Buttons** (4): [ ] (Re-edit …); [ ] (Delete …); [ ] View all ( ); [ ] Clear all
- **aria-labels** (2): [ ] Re-edit …; [ ] Delete …
- **Sections** (5): [ ] Library; [ ] Chat; [ ] Script Studio; [ ] Image Studio; [ ] Thumbnail Studio
- **Empty states** (4): [ ] No chats yet; [ ] No scripts yet; [ ] No images yet; [ ] No thumbnails yet
- **Dialogs** (4): [ ] Delete this creation?; [ ] Delete this chat?; [ ] Clear all ?; [ ] (SheetTitle)

## `src/routes/_app.notifications.tsx`
- **Sections** (1): [ ] Notifications
- **Empty states** (1): [ ] Not available yet

## `src/routes/_app.profile.tsx`
- **Buttons** (8): [ ] Change; [ ] Cancel; [ ] Changing…; [ ] Saving…; [ ] Edit profile; [ ] Uploading…; [ ] Removing…; [ ] Signing out…
- **Dialogs** (1): [ ] Change password
- **Labels** (8): [ ] Current password; [ ] New password; [ ] Confirm new password; [ ] Full name; [ ] Email; [ ] Role; [ ] Website; [ ] Bio
- **Inputs** (8): [ ] (current-password); [ ] (At least 8 characters); [ ] (confirm-new-password); [ ] (fullname); [ ] (p-email); [ ] (role); [ ] (site); [ ] (bio)
- **Placeholders** (1): [ ] At least 8 characters
- **Sections** (3): [ ] Profile; [ ] Profile information; [ ] Security

## `src/routes/_app.projects.$projectId.tsx`
- **Buttons** (14): [ ] (Open …); [ ] (Unlink …); [ ] (Button); [ ] Back to projects; [ ] Share; [ ] Duplicate; [ ] Settings; [ ] Link existing; [ ] New script; [ ] New image; [ ] New thumbnail; [ ] New chat; [ ] Delete; [ ] Close
- **aria-labels** (2): [ ] Open …; [ ] Unlink …
- **Dialogs** (1): [ ] (DialogTitle)
- **Empty states** (7): [ ] Project not found; [ ] No scripts linked to this project; [ ] No images yet; [ ] No thumbnails yet; [ ] No files linked to this project; [ ] No chats linked to this project; [ ] Nothing has happened yet
- **Links** (6): [ ] Back to projects; [ ] Plan something; [ ] New script; [ ] New image; [ ] New thumbnail; [ ] New chat
- **Tabs** (8): [ ] Overview; [ ] Scripts; [ ] Images; [ ] Thumbnails; [ ] Files; [ ] Chats; [ ] Activity; [ ] Settings
- **Labels** (4): [ ] Name; [ ] Description; [ ] Tags; [ ] Visibility
- **Inputs** (2): [ ] (Input); [ ] (Textarea)
- **Selects** (1): [ ] (SelectTrigger)

## `src/routes/_app.projects.index.tsx`
- **Sections** (2): [ ] Projects; [ ] Archived
- **Buttons** (6): [ ] Create project; [ ] Cancel; [ ] (Button); [ ] Retry; [ ] Clear filters; [ ] (Project options)
- **Dialogs** (1): [ ] Create project
- **Labels** (6): [ ] Name; [ ] Description; [ ] Cover colour; [ ] Cover pattern; [ ] Tags; [ ] Template
- **Inputs** (4): [ ] (e.g. Autumn Campaign); [ ] (What is this project for?); [ ] (comma, separated); [ ] (Search projects or tags…)
- **Placeholders** (4): [ ] e.g. Autumn Campaign; [ ] What is this project for?; [ ] comma, separated; [ ] Search projects or tags…
- **aria-labels** (4): [ ] Cover colour: …; [ ] Grid view; [ ] List view; [ ] Project options
- **Selects** (1): [ ] (SelectTrigger)
- **Menu items** (7): [ ] All projects; [ ] Favourites; [ ] Archived; [ ] Open; [ ] Duplicate; [ ] (DropdownMenuItem); [ ] Delete
- **Empty states** (2): [ ] Couldn't load your projects; [ ] No projects match your search
- **Links** (2): [ ] % complete; [ ] (Link)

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
- **Buttons** (12): [ ] (Button); [ ] Disable; [ ] Enable; [ ] Cancel; [ ] Disabling…; [ ] Starting…; [ ] Verifying…; [ ] Done; [ ] Revoking…; [ ] Delete; [ ] Deleting…; [ ] Reset
- **Dialogs** (5): [ ] Disable two-factor authentication; [ ] Enable two-factor authentication; [ ] Scan this code with an authenticator app; [ ] Two-factor authentication enabled; [ ] Delete your account
- **Labels** (4): [ ] Current password; [ ] 6-digit code; [ ] Type DELETE to confirm; [ ] Settings form
- **Inputs** (6): [ ] (twofactor-disable-password); [ ] (twofactor-enable-password); [ ] (123456); [ ] (delete-password); [ ] (delete-confirm); [ ] (Input)
- **Placeholders** (1): [ ] 123456
- **Sections** (1): [ ] Settings
- **aria-labels** (1): [ ] Settings sections
- **Switches** (1): [ ] (Switch)
- **Selects** (1): [ ] (SelectTrigger)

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
