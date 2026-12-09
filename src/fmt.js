export function fmtTime(d) {
  const x = d instanceof Date ? d : new Date(d)
  const hh = String(x.getHours()).padStart(2, '0')
  const mm = String(x.getMinutes()).padStart(2, '0')
  return hh + ':' + mm
}

export function fmtDate(d) {
  const x = d instanceof Date ? d : new Date(d)
  const dd = String(x.getDate()).padStart(2, '0')
  const mo = String(x.getMonth() + 1).padStart(2, '0')
  return dd + '/' + mo + '/' + x.getFullYear()
}

export function fmtShort(d) {
  const x = d instanceof Date ? d : new Date(d)
  return fmtDate(x).slice(0, 5) + ' · ' + fmtTime(x)
}
