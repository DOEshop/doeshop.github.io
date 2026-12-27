const fullList = new URLSearchParams(location.search).has('all');
if (fullList) document.querySelector('.more').hidden = true;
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
  const visible = posts.filter(p => filter === '전체' || category(p) === filter).slice(0, fullList ? undefined : 12);
  for (const post of visible) {
    const row = rows.insertRow();
    cell(row, post.number, 'num');
    const subject = cell(row, '', 'subject');
    const tag = document.createElement('span');
    tag.className = 'tag';
    tag.textContent = category(post);
    const link = document.createElement('a');
    link.href = 'thread.html?post=' + Number(post.number);
    link.textContent = post.title.replace(/^\[(디아블로|POE2)\]\s*/i, '')  .replace(/ · [a-f0-9-]{36}$/i, '') || post.title;
    subject.append(tag, link);
    cell(row, post.user?.login || '—', 'author');
    cell(row, new Date(post.created_at).toLocaleDateString('ko-KR',{timeZone:'Asia/Seoul'}), 'date');
    cell(row, Math.max(0, post.comments - (/ · [a-f0-9-]{36}$/i.test(post.title) ? 1 : 0)));
  }
  if (loaded) message.textContent = visible.length ? '' : '최근 게시글 중 이 분류의 글이 없습니다.';
  message.hidden = !message.textContent;
}
for (const button of filters) button.addEventListener('click', () => {
  filter = button.textContent;
  for (const tab of filters) tab.setAttribute('aria-pressed', String(tab === button));
  document.querySelector('#write').href = 'thread.html?new=1&category=' + encodeURIComponent(filter);
  render();
});
async function refresh() {
  try {
    let page = 1;
    const entries = [];
    do {
      const res = await fetch('https://api.github.com/repos/DOEshop/doeshop.github.io/discussions?per_page=100&sort=created&direction=desc&page=' + page);
      if (!res.ok) throw new Error(String(res.status));
      entries.push(...await res.json());
      if (!fullList || !(res.headers.get('Link') || '').includes('rel="next"')) break;
      page++;
    } while (true);
    posts = entries;
    loaded = true;
    render();
  } catch {
    if (!loaded) message.textContent = '최근 글을 불러오지 못했습니다. 게시판 전체 보기에서 확인해 주세요.';
  }
}
refresh();
window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
