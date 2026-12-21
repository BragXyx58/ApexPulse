import { Link, NavLink } from 'react-router-dom'
import { pageWidth } from '../components/layout/page'
import { usePageTitle } from '../hooks/usePageTitle'
import { cx } from '../lib/cx'
import { LEGAL_UPDATED, legalDocs, legalPages, SUPPORT_EMAIL, type LegalKey } from '../lib/legal'

type Props = { page: LegalKey | 'contact' }

function LegalNav() {
  return (
    <nav aria-label="Legal" className="flex flex-wrap gap-1.5 lg:gap-2">
      {legalPages.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          className={({ isActive }) =>
            cx(
              'inline-flex items-center rounded-full px-3.5 py-2 transition',
              isActive ? 'bg-surface-2 type-body-s-semibold text-fg' : 'type-body-s-medium text-muted hover:text-fg',
            )
          }
        >
          {item.label}
        </NavLink>
      ))}
    </nav>
  )
}

function Contact() {
  return (
    <div className="flex max-w-[720px] flex-col gap-6">
      <p className="type-body-s text-fg lg:type-body">
        Questions about the site, your account or Premium? Write to us.
      </p>
      <div className="flex flex-col gap-4 rounded-[18px] border border-line bg-surface p-[18px] lg:rounded-[22px] lg:p-6">
        <div className="flex flex-col gap-1">
          <span className="type-caption text-muted">Email</span>
          <a href={`mailto:${SUPPORT_EMAIL}`} className="break-all type-body-semibold text-accent-text hover:underline">
            {SUPPORT_EMAIL}
          </a>
        </div>
        <p className="type-body-s text-muted">
          If the question is about Premium or a payment, include the email of your ApexPulse account.
        </p>
        <p className="type-body-s text-muted">We usually reply within two business days.</p>
      </div>
      <p className="type-body-s text-muted lg:type-body">
        To cancel Premium or delete your account yourself, open{' '}
        <Link to="/settings" className="text-fg underline">
          Settings
        </Link>
        .
      </p>
    </div>
  )
}

export default function LegalPage({ page }: Props) {
  const doc = page === 'contact' ? null : legalDocs[page]
  usePageTitle(doc ? doc.title : 'Contact')

  return (
    <section className={cx(pageWidth, 'pt-4 pb-16 lg:pt-14 lg:pb-28')}>
      <LegalNav />
      <div className="flex flex-col gap-2 py-7 lg:gap-3 lg:py-10">
        <p className="type-mono-s-bold text-accent-text">Legal</p>
        <h1 className="type-display-m text-fg lg:type-display-l">{doc ? doc.title : 'Contact'}</h1>
        <p className="type-caption text-muted">Last updated {LEGAL_UPDATED}</p>
      </div>
      {doc ? (
        <div className="flex max-w-[720px] flex-col gap-6 lg:gap-8">
          <p className="type-body-s text-fg lg:type-body">{doc.intro}</p>
          {doc.sections.map((section) => (
            <section key={section.title} className="flex flex-col gap-2 lg:gap-2.5">
              <h2 className="type-heading-s text-fg">{section.title}</h2>
              <p className="type-body-s text-muted lg:type-body">{section.text}</p>
            </section>
          ))}
        </div>
      ) : (
        <Contact />
      )}
    </section>
  )
}
