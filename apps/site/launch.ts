// Only show the form if the private register is connected. A standalone
// release can still demonstrate the workflow without capturing any details.
export function launchContent(html: string, enquiries: boolean, pilot: boolean) {
  const page = html
    .replace('{{PILOT_LINK}}', pilot ? '<a class="sign-link" href="/sign-in">Sign in {{LogIn}}</a>' : '')
    .replace('{{PILOT_FOOT}}', pilot ? '<a href="/sign-in">Pilot sign in</a>' : '')
    .replace(
      '{{CONTACT_TEXT}}',
      enquiries
        ? 'Tell us which step slows your reports down. We’ll use a fictional site to show how your team can generate maps, revise a design and decide when to involve a specialist.'
        : 'See how a consultant generates five maps, revises a design and checks a report using fictional data.',
    )
  if (enquiries) return page
  return page
    .replace(
      /<!-- ENQUIRY -->[\s\S]+?<!-- \/ENQUIRY -->/,
      `<div class="direct" id="contact-options">
       <h3>Watch the recorded demo</h3>
       <p>Live demo requests are unavailable here. Try again later or watch the full walkthrough now.</p>
       <a class="btn" href="/watch">{{CirclePlay}} Watch the full demo</a>
     </div>`,
    )
    .replace(
      /<!-- PRIVACY -->[\s\S]+?<!-- \/PRIVACY -->/,
      '<p>This page has no registration form, advertising trackers or third-party video player. Vercel serves the site and may process technical request information to operate it.</p>',
    )
}
