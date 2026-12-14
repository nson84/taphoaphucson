export function sellPrice(item) {
  const price = Number(item.unitPrice) || 0
  const value = Number(item.discountValue) || 0
  const discount = item.discountType === 'PERCENT'
    ? Math.round((price * Math.min(value, 100)) / 100)
    : value
  return price - Math.min(Math.max(discount, 0), price)
}

export function lineTotal(item) {
  return (Number(item.qty) || 0) * sellPrice(item)
}
