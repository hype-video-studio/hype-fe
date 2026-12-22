import { expect, it } from 'vitest';
import { videoResultLinks } from '~/utils/generation/video-result';

const project = '00000000-0000-4000-8000-000000000071';
const id = '00000000-0000-4000-8000-000000000072';
const endpoint = '/api/flows/' + project + '/studio';

it('opens a generated version within its source project', () => {
  expect(videoResultLinks(endpoint, { id, projectId: project })).toEqual({
    video: endpoint + '/video?version=' + id,
    editor: '/edit?flow=' + project + '&version=' + id,
    version: true
  });
});

it('preserves the original links for legacy results', () => {
  const legacy = {
    video: '/api/flows/' + id + '/studio/video',
    editor: '/edit?flow=' + id,
    version: false
  };
  expect(videoResultLinks(endpoint, { id })).toEqual(legacy);
  expect(videoResultLinks(endpoint, { id, projectId: null })).toEqual(legacy);
});

it('rejects a result scoped to another project and invalid path segments', () => {
  expect(videoResultLinks(endpoint, { id, projectId: id })).toBeNull();
  expect(videoResultLinks(endpoint, { id, projectId: '' })).toBeNull();
  expect(videoResultLinks(endpoint, { id: '../studio' })).toBeNull();
  expect(
    videoResultLinks(endpoint, { id: id + '#x', projectId: project })
  ).toBeNull();
});
