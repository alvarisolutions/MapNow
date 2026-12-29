export const find = <T extends Element = HTMLElement>(q: string) => document.querySelector<T>(q)!
export const all = <T extends Element = HTMLElement>(q: string) =>
  Array.from(document.querySelectorAll<T>(q))

const nav = find('nav')
const trigger = find<HTMLButtonElement>('.nav-toggle')
const mobileLogin = document.querySelector('.sign-link')?.cloneNode(true) as HTMLElement | undefined
if (mobileLogin) {
  mobileLogin.classList.add('mobile')
  nav.append(mobileLogin)
}
function menu(open: boolean) {
  nav.classList.toggle('open', open)
  trigger.setAttribute('aria-expanded', String(open))
  trigger.setAttribute('aria-label', open ? 'Close menu' : 'Open menu')
}
trigger.addEventListener('click', (event) => {
  const opening = !nav.classList.contains('open')
  menu(opening)
  // The navigation precedes its mobile disclosure button in document order.
  if (opening && event.detail === 0) nav.querySelector('a')?.focus()
})
document.addEventListener('click', (e) => {
  if (!trigger.contains(e.target as Node)) menu(false)
})
document.addEventListener('keydown', (e) => {
  if (e.key === 'Escape' && nav.classList.contains('open')) {
    menu(false)
    trigger.focus()
  }
})
document.addEventListener('focusin', (e) => {
  if (!(e.target as Element).closest('.site-head')) menu(false)
})
