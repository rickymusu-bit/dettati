// @vitest-environment node
import {readFile,mkdtemp,writeFile,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {spawnSync} from 'node:child_process';
import {expect,it} from 'vitest';
const workflow=await readFile(new URL('../.github/workflows/pages.yml',import.meta.url),'utf8');
const revisionStep=workflow.split('      - name: Check deployment revision\n')[1]?.split('      - name: Deploy\n')[0];
const guard=revisionStep?.split('        run: |\n')[1]?.split('\n').map(line=>line.replace(/^          /,'')).join('\n');
async function check(mainSha,sourceSha,apiFailure=false){
  expect(guard).toBeTruthy();
  const root=await mkdtemp(join(tmpdir(),'dettati-deploy-'));
  try{
    await writeFile(join(root,'gh'),'#!/bin/sh\nif [ "$TEST_API_FAILURE" = 1 ]; then exit 1; fi\nprintf "%s\\n" "$TEST_MAIN_SHA"\n',{mode:0o755});
    const output=join(root,'output');await writeFile(output,'');
    const result=spawnSync('bash',['-e','-c',guard],{encoding:'utf8',env:{...process.env,PATH:root+':'+process.env.PATH,GITHUB_REPOSITORY:'rickymusu-bit/dettati',GITHUB_SHA:sourceSha,GITHUB_OUTPUT:output,TEST_MAIN_SHA:mainSha,TEST_API_FAILURE:apiFailure?'1':'0'}});
    return {status:result.status,output:await readFile(output,'utf8')};
  }finally{await rm(root,{recursive:true,force:true});}
}
it('allows the current revision but refuses the older build even when it finishes last',async()=>{
  const current='a'.repeat(40),previous='b'.repeat(40);
  expect(await check(current,current)).toEqual({status:0,output:'current=true\n'});
  expect(await check(current,previous)).toEqual({status:0,output:'current=false\n'});
  expect(workflow.split('      - name: Deploy\n')[1]).toContain("if: steps.freshness.outputs.current == 'true'");
});
it('does not authorize publication when the main revision cannot be checked',async()=>{
  expect(await check('a'.repeat(40),'a'.repeat(40),true)).toEqual({status:1,output:''});
});
