import Link from 'next/link';
import { ArrowDownRight, ArrowRight, Bell, CalendarDays, ChevronRight, CircleHelp, Home, LogOut, Phone, TicketCheck } from 'lucide-react';
import { currentAccount } from '../lib/auth';
import { query } from '../lib/db';
import { displayDate } from '../lib/dates';
import { bookFacility, cancelBooking, createRequest, createVisit, publishNotice, recordVisit, revokeVisit, signIn, signOut, updateRequest } from './actions';
import { SharePass } from './pwa';

export const dynamic = 'force-dynamic';

const sections = [
  { id: 'home', title: 'Overview', icon: Home, description: '' },
  { id: 'visits', title: 'Visitor access', icon: TicketCheck, description: 'Create passes or record guest arrivals and departures.' },
  { id: 'notices', title: 'Noticeboard', icon: Bell, description: 'Read the latest updates from property management.' },
  { id: 'bookings', title: 'Facilities', icon: CalendarDays, description: 'See what’s available and reserve a time.' },
  { id: 'requests', title: 'Service requests', icon: CircleHelp, description: 'Report an issue and track its progress.' },
  { id: 'directory', title: 'Contacts', icon: Phone, description: 'Find the right person to call at your property.' },
] as const;

type Notice = { id: number; title: string; body: string; published_at: Date };
type Visit = { id: number; guest: string; code: string; starts_at: Date; ends_at: Date; revoked_at: Date | null; arrived_at: Date | null; departed_at: Date | null; unit: string };
type Booking = { id: number; starts_at: Date; name: string; resident: string; unit: string };
type Request = { id: number; title: string; detail: string; status: string; unit: string; created_at: Date };
type Facility = { id: number; name: string };

const messages: Record<string, string> = {
  login: 'Sign-in failed. Check your details or try again in 10 minutes.',
  saved: 'Changes saved.',
  invalid: 'Check the form and try again.',
  denied: 'Your account cannot perform this action.',
  unavailable: 'This item is no longer available.',
  pass: 'No eligible visit found for that code and action.',
  slot: 'That time is unavailable. Choose another slot.',
};

function Brand() {
  return <Link href="/" className="brand"><span className="brand-symbol"><ArrowDownRight size={23} /></span><span>MidPoint<span className="brand-light">Link</span></span></Link>;
}

function Empty({ children }: { children: React.ReactNode }) {
  return <p className="empty">{children}</p>;
}

function HiddenId({ id }: { id: number }) {
  return <input type="hidden" name="id" value={id} />;
}

function NoticeList({ notices }: { notices: Notice[] }) {
  if (!notices.length) return <Empty>No notices have been published.</Empty>;
  return <div className="records">{notices.map((notice) => <article className="record" key={notice.id}>
    <small>{displayDate.format(notice.published_at)}</small><h3>{notice.title}</h3><p>{notice.body}</p>
  </article>)}</div>;
}

export default async function Portal({ searchParams }: { searchParams: Promise<{ view?: string; status?: string }> }) {
  const [account, params] = await Promise.all([currentAccount(), searchParams]);
  if (!account) return <main className="login-layout">
    <div className="login-hero">
      <Brand />
      <div className="hero-copy"><p className="eyebrow">Your property, connected</p><h1>Good things<br />are close<br /><em>to home.</em></h1><p>Manage visits, stay informed and get help from your property team.</p></div>
      <div className="hero-lines" aria-hidden="true"><i /><i /><i /></div>
    </div>
    <section className="login-form"><div>
      <span className="eyebrow">Property portal</span><h2>Welcome back</h2><p>Sign in with the account supplied by your property team.</p>
      {params.status === 'login' && <p role="alert" className="feedback error">{messages.login}</p>}
      <form action={signIn} className="form">
        <label>Email address<input type="email" name="email" autoComplete="username" maxLength={254} required /></label>
        <label>Password<input type="password" name="password" autoComplete="current-password" maxLength={256} required /></label>
        <button className="primary">Sign in <ArrowRight size={18} /></button>
      </form>
    </div></section>
  </main>;

  const isResident = account.role === 'resident';
  const isManager = account.role === 'manager';
  const navigation = sections.filter(({ id }) => account.role !== 'concierge' || !['requests', 'bookings'].includes(id));
  const page = navigation.find(({ id }) => id === params.view) ?? sections[0];
  const feedback = typeof params.status === 'string' && Object.hasOwn(messages, params.status) ? messages[params.status] : undefined;
  const site = [account.site_id];
  let content: React.ReactNode;

  if (page.id === 'home' || page.id === 'notices') {
    const notices = (await query<Notice>('SELECT id, title, body, published_at FROM notices WHERE site_id = $1 ORDER BY published_at DESC, id DESC', site)).rows;
    content = page.id === 'home' ? <>
      <div className="hero"><div><p className="eyebrow">{account.site}</p><h1>Welcome, {account.name.split(' ')[0]}.</h1><p>{account.unit ? 'Unit ' + account.unit : isManager ? 'Property management' : 'Concierge desk'}</p></div><ArrowDownRight aria-hidden="true" /></div>
      <h2 className="section-heading">Quick access</h2>
      <div className="quick-grid">{navigation.slice(1).map(({ id, icon: Icon, title, description }) => <Link key={id} href={'/?view=' + id} className="quick">
        <span className="quick-icon"><Icon size={22} /></span><ChevronRight size={17} className="quick-arrow" />
        <h3>{title}</h3><p>{description}</p>
      </Link>)}</div>
      <div className="section-bar"><h2>Latest notices</h2><Link href="/?view=notices">View noticeboard <ArrowRight size={15} /></Link></div>
      <NoticeList notices={notices.slice(0, 3)} />
    </> : <>
      {isManager && <form className="form panel" action={publishNotice}><h2>Publish a notice</h2>
        <label>Title<input name="title" required maxLength={120} /></label>
        <label>Message<textarea name="body" required maxLength={3000} /></label><button className="primary">Publish notice</button>
      </form>}
      <NoticeList notices={notices} />
    </>;
  } else if (page.id === 'visits') {
    const visits = (await query<Visit>(`SELECT v.id, v.guest, v.code, v.starts_at, v.ends_at, v.revoked_at, v.arrived_at, v.departed_at, a.unit
        FROM visits v JOIN accounts a ON a.site_id = v.site_id AND a.id = v.resident_id
        WHERE v.site_id = $1 AND ($2::integer IS NULL OR v.resident_id = $2)
        ORDER BY v.starts_at DESC, v.id DESC LIMIT 100`, [account.site_id, isResident ? account.id : null])).rows;
    const now = Date.now();
    content = <>
      {isResident ? <form className="form panel" action={createVisit}><h2>Create a visitor pass</h2>
        <p>Use South African time. Passes can cover up to seven days.</p>
        <label>Guest name<input name="guest" required maxLength={100} /></label>
        <div className="field-grid"><label>Valid from<input type="datetime-local" name="starts" required /></label>
          <label>Valid until<input type="datetime-local" name="ends" required /></label></div>
        <button className="primary">Create pass</button>
      </form> : <form className="form panel" action={recordVisit}><h2>Concierge check-in</h2>
        <label>Visitor pass code<input name="code" autoComplete="off" required maxLength={20} /></label>
        <div className="controls"><button className="primary" name="operation" value="arrive">Record arrival</button>
          <button className="quiet" name="operation" value="depart">Record departure</button></div>
      </form>}
      <h2 className="section-heading">Recent passes</h2>
      {!visits.length && <Empty>No visitor passes to show.</Empty>}
      <div className="records">{visits.map((visit) => {
        const state = visit.departed_at ? 'Departed' : visit.arrived_at ? 'On site' : visit.revoked_at ? 'Revoked'
          : visit.ends_at.getTime() <= now ? 'Expired' : visit.starts_at.getTime() > now ? 'Scheduled' : 'Valid';
        return <article className="record" key={visit.id}><span className="tag">{state}</span>
          <h3>{visit.guest}{!isResident && visit.unit ? ' · Unit ' + visit.unit : ''}</h3>
          <p>{displayDate.format(visit.starts_at)} – {displayDate.format(visit.ends_at)}</p>
          {visit.arrived_at && <small>Arrived {displayDate.format(visit.arrived_at)}</small>}
          {visit.departed_at && <small>Departed {displayDate.format(visit.departed_at)}</small>}
          {isResident && ['Scheduled', 'Valid'].includes(state) && <>
            <code>{visit.code.match(/.{4}/g)?.join(' ')}</code><div className="controls">
              <SharePass code={visit.code} site={account.site} start={displayDate.format(visit.starts_at)} end={displayDate.format(visit.ends_at)} />
              <form action={revokeVisit}><HiddenId id={visit.id} /><button className="quiet">Revoke pass</button></form>
            </div>
          </>}
        </article>;
      })}</div>
    </>;
  } else if (page.id === 'bookings') {
    const [facilityRows, bookingRows] = await Promise.all([
      query<Facility>('SELECT id, name FROM facilities WHERE site_id = $1 ORDER BY name', site),
      query<Booking>(`SELECT b.id, b.starts_at, f.name, a.name AS resident, a.unit
        FROM bookings b JOIN facilities f ON f.site_id = b.site_id AND f.id = b.facility_id
        JOIN accounts a ON a.site_id = b.site_id AND a.id = b.resident_id
        WHERE b.site_id = $1 AND b.cancelled_at IS NULL AND b.starts_at > now()
        AND ($2::integer IS NULL OR b.resident_id = $2) ORDER BY b.starts_at`, [account.site_id, isResident ? account.id : null]),
    ]);
    const facilities = facilityRows.rows;
    content = <>
      {isResident && facilities.length > 0 && <form className="form panel" action={bookFacility}><h2>Reserve a facility</h2>
        <p>One-hour slots in South African time, up to 30 days ahead.</p>
        <label>Facility<select name="facility" required>{facilities.map((facility) => <option key={facility.id} value={facility.id}>{facility.name}</option>)}</select></label>
        <div className="field-grid"><label>Date<input type="date" name="date" required /></label>
          <label>Start time<select name="hour" required>{Array.from({ length: 24 }, (_, hour) => String(hour).padStart(2, '0')).map((hour) => <option key={hour} value={hour}>{hour}:00</option>)}</select></label></div>
        <button className="primary">Reserve time</button>
      </form>}
      {!facilities.length && <Empty>No facilities have been configured for this property.</Empty>}
      <h2 className="section-heading">Upcoming bookings</h2>
      {!bookingRows.rows.length && <Empty>No upcoming bookings.</Empty>}
      <div className="records">{bookingRows.rows.map((booking) => <article className="record" key={booking.id}>
        <h3>{booking.name}</h3><p>{displayDate.format(booking.starts_at)}</p>
        {isResident ? <form action={cancelBooking}><HiddenId id={booking.id} /><button className="quiet">Cancel booking</button></form> :
          <small>{booking.resident} · Unit {booking.unit}</small>}
      </article>)}</div>
    </>;
  } else if (page.id === 'requests') {
    const requests = (await query<Request>(`SELECT r.id, r.title, r.detail, r.status, r.created_at, a.unit
      FROM requests r JOIN accounts a ON a.site_id = r.site_id AND a.id = r.resident_id
      WHERE r.site_id = $1 AND ($2::integer IS NULL OR r.resident_id = $2) ORDER BY r.created_at DESC`,
    [account.site_id, isResident ? account.id : null])).rows;
    content = <>
      {isResident && <form className="form panel" action={createRequest}><h2>Log a service request</h2>
        <label>Subject<input name="title" required maxLength={120} /></label>
        <label>What needs attention?<textarea name="detail" required maxLength={3000} /></label>
        <button className="primary">Submit request</button>
      </form>}
      <h2 className="section-heading">{isResident ? 'Your requests' : 'Property requests'}</h2>
      {!requests.length && <Empty>No service requests yet.</Empty>}
      <div className="records">{requests.map((request) => <article className="record" key={request.id}><span className="tag">{request.status}</span>
        <h3>{request.title}</h3><small>{displayDate.format(request.created_at)}{isManager && ' · Unit ' + request.unit}</small><p>{request.detail}</p>
        {isManager && <form className="controls" action={updateRequest}><HiddenId id={request.id} />
          <label>Status<select name="status" defaultValue={request.status}><option>Open</option><option>In progress</option><option>Resolved</option></select></label>
          <button className="quiet">Update status</button></form>}
      </article>)}</div>
    </>;
  } else {
    const contacts = (await query<{ id: number; name: string; phone: string }>('SELECT id, name, phone FROM directory WHERE site_id = $1 ORDER BY name', site)).rows;
    content = contacts.length ? <div className="records">{contacts.map((contact) => <article className="record" key={contact.id}>
      <h3>{contact.name}</h3><a href={'tel:' + contact.phone.replace(/[^0-9+]/g, '')}>{contact.phone}</a>
    </article>)}</div> : <Empty>No property contacts have been configured.</Empty>;
  }

  return <div className="shell">
    <aside className="sidebar"><Brand />
      <nav aria-label="Main navigation">{navigation.map(({ id, title, icon: Icon }) =>
        <Link key={id} aria-current={page.id === id ? 'page' : undefined} href={id === 'home' ? '/' : '/?view=' + id}><Icon size={19} />{title}</Link>)}</nav>
      <form action={signOut}><button className="logout"><LogOut size={18} /> Sign out</button></form>
    </aside>
    <main className="workspace"><header className="topline"><span>{account.site}</span><span>{account.name}</span></header>
      {page.id !== 'home' && <div className="page-title"><h1>{page.title}</h1><p>{page.description}</p></div>}
      {feedback && <p role={params.status === 'saved' ? 'status' : 'alert'} className={'feedback ' + (params.status === 'saved' ? '' : 'error')}>{feedback}</p>}
      {content}
    </main>
  </div>;
}
