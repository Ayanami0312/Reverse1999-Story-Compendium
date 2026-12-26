// 把阅读版剧情统一成一种写法：只改标记，不改文字。
// 用法：node unify.mjs <仓库目录> [--check]    （--check 只检查，不写入）
//
//   人名    **名字：** / **名字**: / <strong>名字:</strong>  ->  **名字:**
//   加粗    <strong> <b>  ->  **        斜体  <em> <i>  ->  *
//   分隔线  ***  ->  ---               转义  &lt;  ->  \<        <glitch> 只是游戏内特效，去掉
//
// <ruby> <del> <sup> <u> <br> 没有对应的 Markdown 写法，原样保留。
// 只要文字有变化，或出现不认识的标签，就列出位置、以 1 退出，一个文件都不写。
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import { pathToFileURL } from 'node:url';

const KNOWN = new Set(['a', 'br', 'del', 'details', 'marktop', 'rt', 'ruby', 'sup', 'summary', 'u']);
const inner = (nested) => `((?:\\\\.|[^<*\\\\\\n]|</?(?:ruby|rt|del|sup|u|br)>|${nested})+)`;
const BOLD = new RegExp(`<(strong)>${inner('\\*(?!\\*)(?:\\\\.|[^*\\\\\\n])+\\*')}</\\1>`, 'g');
const ITALIC = new RegExp(`<(em)>${inner('\\*\\*(?:\\\\.|[^*\\\\\\n])+\\*\\*')}</\\1>`, 'g');

/** 统一标签名；套着自己的只留最外层；遇到换行先收尾，下一行再重新开始。 */
function tidyTags(text) {
  const name = { strong: 'strong', b: 'strong', em: 'em', i: 'em' };
  const open = []; // 当前打开的标签，由外到内，含重复的
  const outer = () => open.filter((tag, i) => open.indexOf(tag) === i);
  const out = text.replace(/<(\/?)(strong|b|em|i)>|(?:<br>|\n)+/g, (all, close, tag) => {
    if (!tag) {
      if (!open.length) return all;
      return outer().reverse().map((t) => `</${t}>`).join('') + all + outer().map((t) => `<${t}>`).join('');
    }
    const kind = name[tag];
    if (!close) return open.push(kind) && open.indexOf(kind) === open.length - 1 ? `<${kind}>` : '';
    const at = open.lastIndexOf(kind);
    if (at < 0) return all;
    open.splice(at, 1);
    return open.includes(kind) ? '' : `</${kind}>`;
  });
  return out.replace(/<(strong|em)>(<(strong|em)><\/\3>)?<\/\1>/g, '');
}

export function unify(text) {
  let out = tidyTags(text.replace(/<\/?glitch>/g, '')).replace(/&lt;/g, '\\<');
  // 由内向外；第二遍处理加粗里的斜体。
  for (let pass = 0; pass < 2; pass++) out = out.replace(BOLD, '**$2**').replace(ITALIC, '*$2*');
  return out
    .replace(/^\*\*([^*\n]{1,80}?)[:：]\*\*/gm, '**$1:**')
    .replace(/^\*\*([^*\n]{1,80}?)\*\*[ \t]*[:：]/gm, '**$1:**')
    .replace(/(?<=\n\n)\*{3}[ \t]*(?=\n\n|\n?$)/g, '---');
}

/** 去掉全部标记后的文字，用来确认转换前后一字不差。 */
export const plain = (text) =>
  text
    .replace(/&lt;/g, '\\<')
    .replace(/<\/?(?:strong|b|em|i|glitch)>/g, '')
    .replace(/^\*{3}[ \t]*$/gm, '---')
    .replace(/(?<!\\)\*/g, '')
    .replace(/[ \t]*[:：]/g, ':');

export function problems(before, after) {
  const found = [];
  if (plain(before) !== plain(after)) found.push('文字有变化');
  for (const [line, text] of after.split('\n').entries()) {
    // 剧情里有 <I think…> 这样的正文，所以只认成对的闭合标签。
    for (const [, tag] of text.matchAll(/(?<!\\)<\/([a-zA-Z][\w-]*)>/g)) {
      if (!KNOWN.has(tag)) found.push(`第 ${line + 1} 行：不认识或没转换的标签 <${tag}>`);
    }
  }
  return found;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = process.argv[2] ?? '.';
  const base = join(root, 'readable', 'story_reader_linked');
  const files = readdirSync(base, { recursive: true }).filter((name) => name.endsWith('.md')).map((name) => join(base, name));
  const changed = [];
  let failed = 0;
  for (const file of files) {
    const before = readFileSync(file, 'utf8');
    const after = unify(before);
    for (const problem of problems(before, after)) {
      if (++failed <= 40) console.error(`${relative(root, file)}  ${problem}`);
    }
    if (after !== before) changed.push([file, after]);
  }
  if (failed) {
    console.error(`共 ${failed} 处问题，没有写入任何文件。`);
    process.exit(1);
  }
  if (!process.argv.includes('--check')) for (const [file, text] of changed) writeFileSync(file, text);
  console.log(`检查 ${files.length} 个文件，${process.argv.includes('--check') ? '需要统一' : '已统一'} ${changed.length} 个。`);
}
