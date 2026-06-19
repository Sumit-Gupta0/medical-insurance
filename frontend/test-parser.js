import { parseOcrText } from './src/utils/parser.js';

const rawText = `12 Monzur Mollaria mm0llah@ft.newyorklife.com 13745 Carnaby Street acworth GA 15060 9832975257 US FEMALE 03/06/1941 175 170 A+ Monzur Mollaria valkiria taylor Forest Park GA 63231 US 9922200309 NO NO NO NO NO 03/06/1941 $200.00 Monzur Mollaria Laura Riedel BaX 0laCo-7555 03/06/1941 FEMALE Other XANAX 37 5 MG 90 $2.86 $257.00 $20.00 $277.00 POLICY NO Not Given
13 daniel taylze d869@netzero.net 16886 SOUTH SIERRA VISTA WAY MARIETTA GA 26476 1763675695 US FEMALE 10/16/1958 170 168 B+ daniel taylze Jacqueline Maier Kennesaw GA 21286 US 6706194543 YES YES YES YES YES Zc Bgn 2972 10/16/1958 daniel taylze Benja Bemelen BaX_01aCo_7556 10/16/1958 FEMALE American Express XANAX 37 .5 MG 90 $0.61 Not Available
14 noisy test name noisy@gmail.com 123 Elm St acworth GA 15060 9832975257 US FEMAL 03l06l1941 175 170 At noisy test name valkiria taylor Forest Park GA 63231 US 9922200309 YE5 N0 Y3S Y35 N0 03|06|1941 $200.00 noisy test name Laura Riedel BaX 0laCo-7555 0310611941 MA1E Other XANAX 37 .5 MG 90 $2.86 $257.00 $20.00 $277.00 Zc Bgn 2973
7 Ria Thress rthress@hotmail.com 5701 rowan road SYLMAR CA $3275 1312294023 Us MALE 03/14/1850 172 180 o+ Ria Thress WARNER BURGESS Arleta CA 38613 US 2106819901 YES NO YES YES YES Yt i7-Un-8946 03/14/1950 $250.00 Ria Thress PATRICK W BaX 0laCp 7049 03/14/1950 MALE Bank XANAX 2 MG 90 $4.17 $375.00 $20.00 $395.00 Not Available`;

console.log(JSON.stringify(parseOcrText(rawText), null, 2));
