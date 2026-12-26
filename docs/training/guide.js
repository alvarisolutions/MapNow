// Keep the written guide usable without scripts. Enlarge a screenshot in its own tab.
const links = Array.from(document.querySelectorAll('figure img'), (image) => {
  const link = document.createElement('a')
  link.target = '_blank'
  link.rel = 'noopener'
  link.href = image.src
  link.title = 'Open full-size screenshot in a new tab'
  image.replaceWith(link)
  link.append(image)
  return link
})

window.addEventListener('beforeprint', () => {
  // The PDF should not link back to files on the author's computer.
  for (const link of links) link.removeAttribute('href')
})
window.addEventListener('afterprint', () => {
  for (const link of links) link.href = link.firstElementChild.src
})
