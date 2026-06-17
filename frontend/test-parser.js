import { parseOcrText } from './src/utils/parser.js';

const rawText = `12 Monzur Mollaria mm0llah@ft.newyorklife.com 13745 Carnaby Street acworth GA 15060 9832975257 US FEMALE 03/06/1941 175 170 A+ Monzur Mollaria valkiria taylor Forest Park GA 63231 US 9922200309 NO NO NO NO NO 03/06/1941 $200.00 Monzur Mollaria Laura Riedel BaX 0laCo-7555 03/06/1941 FEMALE Other XANAX 37 5 MG 90 $2.86 $257.00 $20.00 $277.00 POLICY NO Not Given
13 daniel taylze d869@netzero.net 16886 SOUTH SIERRA VISTA WAY MARIETTA GA 26476 1763675695 US FEMALE 10/16/1958 170 168 B+ daniel taylze Jacqueline Maier Kennesaw GA 21286 US 6706194543 YES YES YES YES YES Zc_Bgn_2972 10/16/1958 daniel taylze Benja Bemelen BaX_01aCo_7556 10/16/1958 FEMALE American Express XANAX 37.5 MG 90 $0.61 Not Available`;

console.log(parseOcrText(rawText).length);
