export const owner = 'rishirana463-hub'
export const github = 'https://github.com/' + owner
export const email = 'rishirana463@gmail.com'
export const linkedin = 'https://www.linkedin.com/in/rishi-rana-256a16349/'
export const tracks = [
  {
    id: 'quickdrop',
    title: 'QuickDrop',
    description: 'Browser file transfer',
    intro:
      'I built QuickDrop to send files between browsers without a cloud upload. The recipient scans a QR code or opens a link to accept.',
    study: {
      title: 'How do I send a large file without filling memory?',
      decision:
        'I read the file in 32 KiB chunks. For direct-to-disk transfers, I make the sender wait for a write receipt after each 1 MiB. That keeps a fast sender from outrunning a slow disk.',
      flow: [
        ['Sender', 'Offer and ICE candidates', 'Signaling server'],
        ['Signaling server', 'Connection details', 'Receiver'],
        ['Sender', 'File chunks over WebRTC', 'Receiver'],
        ['Receiver', 'Write receipts', 'Sender'],
      ],
      source: 'client/src/lib/transfer.js',
      first: 139,
      last: 144,
      why: 'The sender also waits at the end of a file, even if the last chunk falls short of the next 1 MiB boundary.',
      limit:
        'Each 1 MiB batch needs a round trip. In return, I can cap the receiver’s write queue at 1 MiB. Files over 512 MiB need a browser that can write directly to disk.',
      proof:
        'I transferred 2 GiB between two Chromium sessions and checked every saved byte. If the connection breaks, the sender has to start again.',
      result: 'What I tested',
      code: 'await writeToPeer(peer, new Uint8Array(chunk), signal);\noffset = end;\nonProgress?.(offset);\nif (waitForReceipt && (offset % RECEIVE_WINDOW === 0 || offset === file.size)) {\n  await waitForReceipt(offset);\n}',
    },
    tech: 'React / WebRTC / Node.js',
    repo: 'QuickDrop',
    demo: 'https://quickdrop-rishi.onrender.com/',
    pictures: [['Home', 'quick.webp', 780, 452, 'QuickDrop with controls to send or receive a file']],
    steps: [
      [
        'Signal',
        'I use a Node.js WebSocket server to pair the browsers. It holds the invite in memory and relays connection details.',
      ],
      [
        'Transfer',
        'I send the file in 32 KiB chunks over a WebRTC data channel. The app shows the transfer speed and time remaining.',
      ],
      [
        'Confirm',
        'For a disk transfer, I wait for the receiving browser to close the file and send a final receipt before I show success.',
      ],
    ],
  },
  {
    id: 'looplane',
    title: 'LoopLane',
    description: 'Offline coding lessons',
    intro:
      'I built 125 coding lessons across JavaScript, Python, Java and C++. Learners can practise offline, review mistakes and sign in later to sync their progress.',
    study: {
      title: 'What happens when two devices disagree?',
      decision:
        'I let people start a lesson without an account. When they sign in, I merge their device history with the saved account. A learner can keep practising while the account data loads.',
      flow: [
        ['Workbox', 'Cached lessons', 'React app'],
        ['React app', 'Guest progress', 'localStorage'],
        ['Supabase', 'Account history', 'React app'],
        ['React app', 'Merged progress', 'Supabase'],
      ],
      source: 'src/lib/progress.js',
      first: 250,
      last: 252,
      why: 'I use left for the device and right for the account. A learner can open Python on a phone without switching a laptop away from JavaScript.',
      limit:
        'The same lesson can appear in both histories. Adding the XP totals would count some work twice. I keep the higher total. If both devices earn new XP offline, that rule can undercount it.',
      proof:
        'For each completed lesson, I keep the earliest completion date and the best accuracy from either device. I keep mistake practice separate for each language.',
      result: 'What carries over',
      code: 'progress.activeCourseId = left.activeCourseId;\nprogress.totalXP = Math.max(left.totalXP, right.totalXP);\nprogress.streak = Math.max(left.streak, right.streak);',
    },
    tech: 'React / Workbox / Supabase',
    repo: 'LoopLane',
    demo: 'https://looplane-jogger.vercel.app/',
    pictures: [
      [
        'Dashboard',
        'looplane-dashboard.png',
        2880,
        1800,
        'LoopLane JavaScript learning path with daily progress',
      ],
      ['Phone', 'looplane-path.webp', 780, 1688, 'Variables on the mobile JavaScript path'],
      ['Quiz', 'looplane-lesson.webp', 780, 1688, 'Variables quiz about reassignment'],
    ],
    steps: [
      [
        'Cache',
        'I used Workbox to cache the app and all four courses on the first online visit. That includes 627 questions.',
      ],
      [
        'Offline',
        'I save guest progress in localStorage. A learner can close the browser and return to the same language path without signing in.',
      ],
      [
        'Sync',
        'I use Supabase to sync progress. I merge completed lessons across devices and keep the language choice local to each one.',
      ],
    ],
  },
  {
    id: 'campus',
    title: 'College Complaint Management System',
    short: 'Campus complaints',
    description: 'Role-based ticketing',
    intro:
      'I built a ticketing app where students follow each complaint in one thread. Staff track assignments and deadlines on a Kanban board.',
    study: {
      title: 'Who can read a complaint after reassignment?',
      decision:
        'I built separate dashboards for students, faculty and administrators. The API checks access again on every request, including when someone opens an old link from their inbox.',
      flow: [
        ['React dashboard', 'Ticket request and JWT', 'Express API'],
        ['Express API', 'Role and assignment filter', 'MongoDB'],
        ['MongoDB', 'Matching tickets', 'Express API'],
        ['Express API', 'Ticket history', 'Dashboard'],
      ],
      source: 'backend/controllers/ticketController.js',
      first: 19,
      last: 24,
      why: 'I filter student requests by the ticket owner. Faculty need both a matching category and an assignment. Admins can see the full list.',
      limit:
        'Checking the list alone would leave individual ticket links unprotected. I also check each ticket by ID before returning it or accepting a change. That means keeping both permission checks in step.',
      proof:
        'If an admin reassigns a complaint, the previous faculty member loses access. I apply the current ticket filter when loading inbox events so old notifications follow the same rule.',
      result: 'After reassignment',
      code: 'export const ticketScope = (user) =>\n  user.role === "student"\n    ? { userId: user._id }\n    : user.role === "faculty"\n      ? { category: "Faculty", assignedFaculty: user._id }\n      : {};',
    },
    tech: 'React / Express / MongoDB',
    repo: 'College-Complaint-Management-System',
    local: '#backend-setup',
    // TODO: Add the public demo and signed-in captures once available.
    pictures: [['Registration', 'college.webp', 780, 452, 'Campusdesk registration form']],
    steps: [
      [
        'Student',
        'My Express API filters tickets by student ID. Students can see their status history and reply to staff.',
      ],
      [
        'Faculty',
        'I check both the category and the assigned faculty ID. When a ticket moves to another person, the previous assignee loses access.',
      ],
      [
        'Admin',
        'I gave admins a view across all categories. They can reassign tickets, change priorities and filter for overdue complaints.',
      ],
    ],
  },
]
export const archive = [
  ['Neighborhood Alert', 'Neighborhood-Alert', 'Report civic issues on a map'],
  ['Image Compressor', 'image-compressor', 'Compress images in the browser'],
  ['Ice Cream Sales Predictor', 'icce-cream-sales-predictor', 'Estimate sales from temperature'],
  ['Weather Application', 'weather', 'Find forecasts by location'],
]
export const saved = [
  ['LoopLane', 'Android packaging', github + '/LoopLane/commit/3182dc4'],
  ['LoopLane', 'Account recovery', github + '/LoopLane/commit/7181957'],
]
// TODO: Add verified HackerRank URLs when available. Keep the role certification text-only.
export function ownedEvents(events) {
  return events
    .filter(
      (e) =>
        e?.type === 'PushEvent' &&
        e.repo?.id !== 1383642657 &&
        e.repo?.name?.startsWith(owner + '/') &&
        /^[a-zA-Z0-9_.-]+$/.test(e.repo.name.slice(owner.length + 1)) &&
        !['.', '..'].includes(e.repo.name.slice(owner.length + 1)) &&
        e.payload?.head &&
        e.payload.ref?.startsWith('refs/heads/'),
    )
    .filter(
      (event, index, pushes) =>
        pushes.findIndex(
          (item) => item.repo.name === event.repo.name && item.payload.ref === event.payload.ref,
        ) === index,
    )
    .slice(0, 2)
    .map(({ repo, payload }) => [
      repo.name.split('/')[1],
      'Pushed to ' + payload.ref.replace(/^refs\/heads\//, ''),
      'https://github.com/' + repo.name + '/commit/' + encodeURIComponent(payload.head),
    ])
}
