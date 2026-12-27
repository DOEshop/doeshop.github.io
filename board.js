const board = 'https://github.com/DOEshop/doeshop.github.io/discussions';
const rows = document.querySelector('#rows');
const message = document.querySelector('#message');
const filters = [...document.querySelectorAll('.filters button')];
let posts = [];
let filter = '전체';
let loaded = false;

function category(post) {
  if (post.category?.slug === 'announcements') return '공지';
  return /^\[(디아블로|POE2)\]/i.exec(post.title)?.[1].toUpperCase() || '자유';
}
function cell(row, value, cls) {
  const td = row.insertCell();
  td.textContent = value;
  if (cls) td.className = cls;
  return td;
}
function render() {
  rows.replaceChildren();
  const visible = posts.filter(p => filter === '전체' || category(p) === filter).slice(0, 12);
  for (const post of visible) {
    const row = rows.insertRow();
    cell(row, post.number, 'num');
    const subject = cell(row, '', 'subject');
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = category(post);
    const link = document.createElement('a');
    link.href = board + '/' + Number(post.number);
    link.textContent = post.title.replace(/^\[(디아블로|POE2)\]\s*/i, '') || post.title;
    subject.append(tag, link);
    cell(row, post.user?.login || '—', 'author');
    cell(row, new Date(post.created_at).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}), 'date');
    cell(row, post.comments);
  }
  if (loaded) message.textContent = visible.length ? '' : '최근 게시글 중 이 분류의 글이 없습니다.';
  message.hidden = !message.textContent;
}
for (const button of filters) button.addEventListener('click', () => {
  filter = button.textContent;
  for (const tab of filters) tab.setAttribute('aria-pressed', String(tab === button));
  const composer = new URL(board + '/new');
  composer.searchParams.set('category','general');
  if (['디아블로','POE2'].includes(filter)) composer.searchParams.set('title','['+filter+'] ');
  document.querySelector('#write').href = composer.href;
  render();
});
async function refresh() {
  try {
    const res = await fetch('https://api.github.com/repos/DOEshop/doeshop.github.io/discussions?per_page=100&sort=created&direction=desc');
    if (!res.ok) throw new Error(String(res.status));
    posts = await res.json();
    loaded = true;
    render();
  } catch {
    if (!loaded) message.textContent = '최근 글을 불러오지 못했습니다. 게시판 전체 보기에서 확인해 주세요.';
  }
}
refresh();
window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
