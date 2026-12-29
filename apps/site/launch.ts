// Generate only the actions available in this environment. If the private
// register is unavailable, visitors still have a real, zero-capture route.
export function launchContent(html: string, enquiries: boolean, pilot: boolean) {
  const contact = 'https://catalise.com.au/contact'
  let page = html
    .replace('{{PILOT_LINK}}', pilot ? '<a class="sign-link" href="/sign-in">Sign in {{LogIn}}</a>' : '')
    .replace('{{PILOT_FOOT}}', pilot ? '<a href="/sign-in">Pilot sign in</a>' : '')
    .replace(
      '{{CONTACT_TEXT}}',
      enquiries
        ? 'Tell us where your team loses time. Catalise will arrange a demonstration by email. We’ll use a fictional site to show what you can do in-house and where to involve a specialist.'
        : 'Tell Catalise where your team loses time. We’ll demonstrate that step with fictional data so you can see how it works without sharing client files.',
    )
  if (enquiries)
    return page.replace(
      '<p class="form-status" role="status" tabindex="-1"></p>',
      '<p class="form-status" role="status" tabindex="-1"></p><a class="other-contact" href="' +
        contact +
        '">Or contact Catalise directly {{ArrowUpRight}}</a>',
    )
  return page
    .replace(
      /<!-- ENQUIRY -->[\s\S]+?<!-- \/ENQUIRY -->/,
      `<div class="direct" id="contact-options">
       <h3>See MapNow with your team</h3>
       <p>Use the contact details on Catalise’s website. Mention <strong>MapNow</strong> and the mapping task you’d like to try.</p>
       <a class="btn" href="${contact}" target="_blank" rel="noopener">Contact Catalise {{ArrowUpRight}}</a>
       <p class="note">Opens Catalise in a new tab. Business details only, please.</p>
     </div>`,
    )
    .replace(
      /<!-- PRIVACY -->[\s\S]+?<!-- \/PRIVACY -->/,
      `<p>This page has no registration form, advertising trackers or third-party video player. Vercel serves the site and may process technical request information to operate it.</p>
    <p>The demo link opens <a href="${contact}">Catalise’s contact page</a>, where you choose which details to share. Please leave client files, addresses and project details out of your enquiry.</p>`,
    )
}
