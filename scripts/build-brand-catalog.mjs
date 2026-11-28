import * as icons from 'simple-icons';
import {mkdirSync, writeFileSync} from 'node:fs';
const catalogue={};for(const icon of Object.values(icons)){if(icon.slug&&icon.path)catalogue[icon.slug]={title:icon.title,hex:icon.hex,path:icon.path,source:icon.source,license:icon.license,guidelines:icon.guidelines};}
mkdirSync('public/data',{recursive:true});
writeFileSync('public/data/brandCatalog.json',JSON.stringify(catalogue));console.log(Object.keys(catalogue).length+' brand icons');
