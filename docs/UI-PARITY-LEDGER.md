# UI parity ledger

Generated from the repo by parsing the JSX (2026-12-14). Every control listed exists today and must exist after the redesign with the same behaviour. Tick each box in the redesign PR for its page. Dynamic labels show their static part (… = dynamic). Pages with almost nothing listed are "coming soon" placeholders.
Total items: 546.


## Moved in the redesign (step 1)

- Dashboard "Quick actions" cards: New AI chat, Generate script, Create image and Create thumbnail are the page icons; Create project and Upload file are buttons under "Continue where you left off". All six are also commands.
- `command-palette.tsx` is now `command-bar.tsx`: same actions and pages, plus projects and files by name.
- Sidebar links to the studios and AI Memory are the page icons. Billing and Sign out are in the profile menu. The old sidebar "Sign out" only opened the login page without signing out; the profile menu's one really signs out.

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
- **Sections** (1): [ ] AI Memory
- **Inputs** (1): [ ] (New memory)
- **aria-labels** (2): [ ] New memory; [ ] Delete memory
- **Placeholders** (1): [ ] e.g. My channel is about budget travel. I prefer a casual, funny tone.
- **Buttons** (2): [ ] (Button); [ ] (Delete memory)
- **Empty states** (1): [ ] No memories yet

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
- **Buttons** (10): [ ] New chat; [ ] (Close chat list); [ ] (More options for …); [ ] (Open chat list); [ ] (Chat options); [ ] (Attach files); [ ] Stop; [ ] Send; [ ] Cancel; [ ] Save
- **aria-labels** (6): [ ] Close chat list; [ ] More options for …; [ ] Open chat list; [ ] Chat options; [ ] Remove …; [ ] Attach files
- **Inputs** (3): [ ] (Search chats); [ ] (Ask CreatorOS anything…); [ ] (Input)
- **Placeholders** (2): [ ] Search chats; [ ] Ask CreatorOS anything…
- **Menu items** (6): [ ] Rename; [ ] Unpin Pin; [ ] Delete; [ ] Export conversation; [ ] Clear messages; [ ] Delete chat
- **Empty states** (1): [ ] Start a new conversation
- **Links** (1): [ ] (a)
- **Paid-locked** (1): [ ] file attachments
- **Selects** (1): [ ] (SelectTrigger)
- **Dialogs** (3): [ ] Rename chat; [ ] Delete this chat?; [ ] Clear all messages?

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
- **aria-labels** (2): [ ] View full size; [ ] Remove reference image
- **Sections** (2): [ ] Image Studio; [ ] Next
- **Fields** (17): [ ] Prompt; [ ] Exact text to overlay (optional); [ ] Platform; [ ] Use case; [ ] Aspect ratio; [ ] Style; [ ] Reference image; [ ] Variations; [ ] Crop presets; [ ] Width; [ ] Height; [ ] Exposure — …; [ ] Contrast — …; [ ] Saturation — …; [ ] Warmth — …; [ ] Shadows — …; [ ] Highlights — …
- **Inputs** (4): [ ] (Describe the image you want to generate…); [ ] (e.g. SALE 50% OFF); [ ] (Things to avoid — text, watermarks, extra limbs…); [ ] (Input)
- **Placeholders** (3): [ ] Describe the image you want to generate…; [ ] e.g. SALE 50% OFF; [ ] Things to avoid — text, watermarks, extra limbs…
- **Paid-locked** (3): [ ] reference image upload; [ ] AI upscale; [ ] Remove background
- **Buttons** (6): [ ] (Remove reference image); [ ] (Button); [ ] Regenerate; [ ] Create variation; [ ] Reset all; [ ] Export
- **Empty states** (1): [ ] No images generated yet
- **Switches** (1): [ ] (Switch)
- **Sliders** (1): [ ] (Slider)
- **Menu items** (1): [ ] (DropdownMenuItem)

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
- **Sections** (2): [ ] Script Studio; [ ] Generated options
- **Buttons** (5): [ ] Export; [ ] Generate; [ ] (Button); [ ] Change tone; [ ] Regenerate section
- **Menu items** (3): [ ] Markdown; [ ] Plain text; [ ] (DropdownMenuItem)
- **Inputs** (4): [ ] (Untitled script); [ ] (What is this script about?); [ ] (e.g. early-stage creators); [ ] (Textarea)
- **Placeholders** (3): [ ] Untitled script; [ ] What is this script about?; [ ] e.g. early-stage creators
- **Fields** (8): [ ] Topic / idea; [ ] Platform; [ ] Audience; [ ] Content type; [ ] Tone; [ ] Language; [ ] Creativity — …%; [ ] Target duration
- **Selects** (1): [ ] (SelectTrigger)
- **Sliders** (1): [ ] (Slider)
- **Paid-locked** (1): [ ] multi-option generate
- **Switches** (1): [ ] (Switch)
- **Empty states** (1): [ ] No script yet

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
- **aria-labels** (3): [ ] View full size; [ ] Remove reference image; [ ] Position …
- **Sections** (2): [ ] Thumbnail Studio; [ ] Next
- **Fields** (11): [ ] Topic / title; [ ] Platform; [ ] Aspect ratio; [ ] Style; [ ] Variations; [ ] Reference image; [ ] Text overlay; [ ] Font size — …px; [ ] Text position; [ ] Shadows — …; [ ] Highlights — …
- **Inputs** (2): [ ] (e.g. I tried the $1 vs $1000 setup); [ ] (Add a headline over the frame)
- **Placeholders** (2): [ ] e.g. I tried the $1 vs $1000 setup; [ ] Add a headline over the frame
- **Paid-locked** (2): [ ] reference image upload; [ ] AI upscale
- **Buttons** (8): [ ] (Remove reference image); [ ] (Button); [ ] Regenerate variation; [ ] Crop; [ ] Resize; [ ] Undo; [ ] Redo; [ ] Export
- **Sliders** (1): [ ] (Slider)
- **Switches** (1): [ ] (Switch)
- **Menu items** (1): [ ] (DropdownMenuItem)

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
