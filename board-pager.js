import {readBoard} from './board-data.js';

function boardPosts(category,limit,before) {
  const params = {select:'id,title,category,author,created_at,board_comments(count)',order:'id.desc',limit};
  if (category !== '전체') params.category = 'eq.' + category;
  if (before != null) params.id = 'lt.' + before;
  return readBoard('board_posts',params);
}

export function setupBoardPager(render,status) {
  const controls = document.getElementById('board-pager');
  const previous = controls.querySelector('[data-prev]');
  const next = controls.querySelector('[data-next]');
  const label = controls.querySelector('span');
  let pages, index, category, limit, cursor, more, busy;

  function buttons() {
    controls.hidden = limit !== 100 || !pages.length;
    previous.disabled = busy || index === 0;
    next.disabled = busy || (index === pages.length-1 && !more);
    label.textContent = (index+1)+'페이지';
  }
  async function show(target) {
    if (busy) return;
    if (!pages[target]) {
      const cache = pages;
      busy = true;
      buttons();
      status.textContent = '게시글을 불러오는 중입니다.';
      try {
        const posts = await boardPosts(category,limit,cursor);
        if (pages !== cache) return;
        more = posts.length === limit;
        if (posts.length || target === 0) {
          pages.push(posts);
          cursor = posts.at(-1)?.id;
        } else target = index;
      } catch {
        if (pages === cache) status.textContent = '게시글을 불러오지 못했습니다. 다시 시도해 주세요.';
        return;
      } finally {
        if (pages === cache) { busy = false; buttons(); }
      }
    }
    index = target;
    render(pages[index]);
    buttons();
  }
  previous.onclick = () => show(index-1);
  next.onclick = () => show(index+1);
  return function reset(filter,pageSize) {
    pages = [];
    index = 0;
    cursor = null;
    busy = more = false;
    category = filter;
    limit = pageSize;
    render([]);
    buttons();
    if (limit) return show(0);
  };
}
