// Run explicitly when updating country aliases; not part of ordinary builds.
import { readFile, writeFile } from 'node:fs/promises';
import countries from 'i18n-iso-countries';
const root=new URL('../',import.meta.url);
const english=JSON.parse(await readFile(new URL('node_modules/i18n-iso-countries/langs/en.json',root),'utf8')).countries;
const names=new Intl.DisplayNames('ko',{type:'region'}),dict={};
for(const [code,aliases] of Object.entries(english)) {
  const ko=code==='KR'?'대한민국':names.of(code);
  for(const alias of [code,countries.alpha2ToAlpha3(code),...[aliases].flat()])dict[alias]=ko;
}
Object.assign(dict,{'Republic of Korea':'대한민국','Korea, Republic of':'대한민국','South Korea':'대한민국','North Korea':'북한','Turkiye':'튀르키예','Turkey':'튀르키예','DR Congo':'콩고민주공화국','Burma (Myanmar)':'미얀마','Undersea Features':'해저 화산 지형','Union of the Comoros':'코모로'});
await writeFile(new URL('lib/place-names-ko-data.js',root),'// ISO aliases from i18n-iso-countries; Korean names from Unicode CLDR / Intl.DisplayNames.\nexport const COUNTRY_NAMES_KO = '+JSON.stringify(dict,null,2)+';\n');
