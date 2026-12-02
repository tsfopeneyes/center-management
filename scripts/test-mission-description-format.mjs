import assert from 'node:assert/strict';
import { parseMissionDescription } from '../src/utils/missionDescriptionFormat.js';
const body = '먼저 인사를 건네는 따뜻함\n\n> 서로 받으라 (로마서 15:7, 개역한글)\n\n- 먼저 인사해요.\n• 같이 앉아요.';
assert.deepEqual(parseMissionDescription(body, 'WELCOME'), [
  {kind:'heading',text:'환대: 먼저 인사를 건네는 따뜻함'},
  {kind:'quote',text:'“서로 받으라” (로마서 15:7)'},
  {kind:'list',items:['먼저 인사해요.','같이 앉아요.']},
]);
assert.deepEqual(parseMissionDescription('기존 설명\n줄바꿈', '다른 미션'), [{kind:'text',text:'기존 설명\n줄바꿈'}]);
assert.deepEqual(parseMissionDescription('**굵은 제목**\n\n- 항목'), [{kind:'heading',text:'굵은 제목'},{kind:'list',items:['항목']}]);
assert.deepEqual(parseMissionDescription('<script>그대로 텍스트</script>'), [{kind:'text',text:'<script>그대로 텍스트</script>'}]);
console.log('Mission description: legacy plain text, Korean heading/verse/list, safe text rendering passed.');
