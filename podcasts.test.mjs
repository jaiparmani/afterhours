import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const {shows,episodes,source,places}=createRequire(import.meta.url)('./podcasts.js');

test('Show results exclude music entries and invalid identifiers',()=>{
  const show={kind:'podcast',collectionName:'Letters',artistName:'Writer',collectionId:42};
  assert.deepEqual(shows({results:[show,{...show,kind:'song'},{...show,collectionId:'42&another=1'}]}),
    [{id:'42',name:'Letters',by:'Writer'}]);
});
test('Only secure, identified podcast audio from this show is listed, newest first',()=>{
  const ep={kind:'podcast-episode',collectionId:1,trackId:20,trackName:'First',episodeUrl:'https://pod.example/1.mp3',releaseDate:'2024-01-01'};
  const results=[ep,ep,{...ep,trackId:21,releaseDate:'2025-01-01'},
    {...ep,trackId:22,episodeContentType:'video'},{...ep,trackId:23,kind:'song'},
    {...ep,trackId:24,collectionId:2},{...ep,trackId:25,episodeUrl:'http://pod.example/2'}];
  assert.deepEqual(episodes({results},{id:'1',name:'Letters'}).map(e=>e.id),['21','20','25']);
  assert.equal(source('http://pod.example/2'),'https://pod.example/2');
  for (const url of ['javascript:evil()','blob:test','https://user:password@pod.example/audio','/relative']) assert.equal(source(url),'');
});
test('Resume positions update existing entries, stop at 50 and clear on end',()=>{
  let records=[];
  for(let id=0;id<55;id++) records=places(records,{id},21.2,false);
  assert.equal(records.length,50);
  records=places(records,{id:12},26.4,false);
  assert.deepEqual(records[0],{id:12,pos:26});
  assert.equal(records.length,50);
  assert.equal(places(records,{id:12},200,true).some(e=>e.id===12),false);
});
