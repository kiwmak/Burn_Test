// Tên thư mục khách hàng: bỏ dấu tiếng Việt, chỉ giữ ký tự an toàn cho đường dẫn/URL.
function customerFolder(name) {
  const ascii = String(name ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'D');
  const safe = ascii.replace(/[^a-zA-Z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '');
  return safe || 'Khach_hang';
}

module.exports = customerFolder;
