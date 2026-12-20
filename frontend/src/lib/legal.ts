export type LegalKey = 'terms' | 'privacy' | 'refunds'

export type LegalDoc = { title: string; intro: string; sections: { title: string; text: string }[] }

export const LEGAL_UPDATED = '20 December 2026'

export const SUPPORT_EMAIL = 'apex.pulse.supportt@gmail.com'

export const legalPages = [
  { to: '/terms', label: 'Terms', title: 'Terms of Service' },
  { to: '/privacy', label: 'Privacy', title: 'Privacy Policy' },
  { to: '/refunds', label: 'Refunds', title: 'Refund Policy' },
  { to: '/contact', label: 'Contact', title: 'Contact' },
]

export const legalDocs: Record<LegalKey, LegalDoc> = {
  terms: {
    title: 'Terms of Service',
    intro:
      'These terms apply when you use ApexPulse, the website with session times for eight motorsport series, F1 results and race analytics. By creating an account you accept them.',
    sections: [
      {
        title: 'Accounts',
        text: 'You need an account for results, favourites and calendar sync. Keep your password to yourself: you are responsible for what happens under your account.',
      },
      {
        title: 'Free and Premium',
        text: 'Free costs nothing and includes calendar sync for up to three series, F1 results and standings. Premium costs $2.99 a month and adds the dashboard, race analytics, Rivalry, PDF race reports, team colours and calendar sync without a series limit.',
      },
      {
        title: 'Payment and renewal',
        text: 'Premium is a monthly subscription. Payments are processed by monobank, and ApexPulse never sees or stores your card number. The subscription renews automatically on the next charge date shown in Settings until you cancel it.',
      },
      {
        title: 'Cancelling',
        text: 'You can cancel any time in Settings → Subscription. Premium stays active until the next charge date and you are not charged again. If a payment fails, Premium ends and the account returns to Free. Your favourites and settings are kept.',
      },
      {
        title: 'Data and accuracy',
        text: 'Schedules, results and telemetry come from public sources and may change or contain mistakes. Session times can move at short notice, so check with the official series before you plan around them. ApexPulse is not affiliated with Formula 1, the FIA or any series organiser. Series and team names belong to their owners.',
      },
      {
        title: 'Fair use',
        text: 'Do not try to break the site, overload it with automated requests or resell its data. Accounts that do this can be suspended.',
      },
      {
        title: 'Changes',
        text: 'When these terms change, the date at the top changes too. Premium users get an email before changes that affect them apply.',
      },
    ],
  },
  privacy: {
    title: 'Privacy Policy',
    intro:
      'ApexPulse keeps only what the site needs to work. This page lists what that is and what you can do about it.',
    sections: [
      {
        title: 'What we store',
        text: 'Your email and a hashed password, display name, time zone and theme, favourite series, drivers and teams, dashboard layout, the private link for calendar sync, the date you accepted these terms, and your subscription status with payment history (amount, date, status).',
      },
      {
        title: 'What we do not store',
        text: 'Card numbers and other payment details stay with monobank. ApexPulse has no ads, no analytics trackers and no third-party cookies.',
      },
      {
        title: 'Why we need it',
        text: 'To show the calendar in your time zone, remember your favourites, send password reset emails, and run and bill Premium.',
      },
      {
        title: 'In your browser',
        text: 'Your sign-in tokens are kept in the local storage of your browser so you stay signed in. Signing out removes them.',
      },
      {
        title: 'Who else sees it',
        text: 'monobank processes payments. Our mail provider delivers password reset emails. Nothing is sold or shared for advertising.',
      },
      {
        title: 'Deleting your data',
        text: 'Delete your account in Settings → Account. This removes the account, favourites and settings and cancels an active subscription. Payment records are kept for accounting, without a link to you.',
      },
      {
        title: 'Your rights',
        text: 'You can ask for a copy of your data, correct it or have it deleted by writing to the address on the Contact page.',
      },
    ],
  },
  refunds: {
    title: 'Refund Policy',
    intro: 'Premium is billed monthly, and you can stop it whenever you want.',
    sections: [
      {
        title: 'Cancelling',
        text: 'Cancel in Settings → Subscription. You keep Premium until the next charge date, and no further payments are taken.',
      },
      {
        title: 'Refunds',
        text: 'A month that has started is not refunded in part. If you were charged by mistake, for example twice or after you cancelled, write to us within 14 days and the full amount goes back to the same card.',
      },
      {
        title: 'How long it takes',
        text: 'Refunds go back through monobank. How soon the money shows on your card depends on your bank.',
      },
    ],
  },
}
