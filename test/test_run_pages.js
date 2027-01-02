/**
 * SPDX-FileCopyrightText: Copyright (c) 2024-2026 Yegor Bugayenko
 * SPDX-License-Identifier: MIT
 */

const { assertThat, is } = require('hamjest');
const Fake = require('./fake');
const Repo = require('../src/repo');
const Run = require('../src/run');

const random = () => Math.floor(Math.random() * 1000000) + 1000;

const ok = () => ({ 'conclusion': 'success', 'steps': [] });

it('reports failure when the failed job is beyond the first page', async () => {
  const id = random();
  const fake = new Fake({
    [`/repos/pg/1${id}/actions/runs/${id}/jobs?per_page=100&page=1`]: {
      'jobs': Array.from({ length: 100 }, ok),
      'total_count': 101
    },
    [`/repos/pg/1${id}/actions/runs/${id}/jobs?per_page=100&page=2`]: {
      'jobs': [{ 'conclusion': 'failure', 'steps': [] }],
      'total_count': 101
    }
  });
  const failed = await new Run(new Repo(await fake.start(), `pg/1${id}`, 'p1'), id).failed();
  await fake.stop();
  assertThat('The failed job on the second page was not noticed', failed, is(true));
});

it('reports failure when the failed job is on the third page', async () => {
  const id = random();
  const fake = new Fake({
    [`/repos/pg/3${id}/actions/runs/${id}/jobs?per_page=100&page=1`]: {
      'jobs': Array.from({ length: 100 }, ok),
      'total_count': 201
    },
    [`/repos/pg/3${id}/actions/runs/${id}/jobs?per_page=100&page=2`]: {
      'jobs': Array.from({ length: 100 }, ok),
      'total_count': 201
    },
    [`/repos/pg/3${id}/actions/runs/${id}/jobs?per_page=100&page=3`]: {
      'jobs': [{ 'conclusion': 'timed_out', 'steps': [] }],
      'total_count': 201
    }
  });
  const failed = await new Run(new Repo(await fake.start(), `pg/3${id}`, 'p3'), id).failed();
  await fake.stop();
  assertThat('The timed out job on the third page was not noticed', failed, is(true));
});

it('denies failure when every job on all pages succeeded', async () => {
  const id = random();
  const fake = new Fake({
    [`/repos/pg/a${id}/actions/runs/${id}/jobs?per_page=100&page=1`]: {
      'jobs': Array.from({ length: 100 }, ok),
      'total_count': 102
    },
    [`/repos/pg/a${id}/actions/runs/${id}/jobs?per_page=100&page=2`]: {
      'jobs': Array.from({ length: 2 }, ok),
      'total_count': 102
    }
  });
  const failed = await new Run(new Repo(await fake.start(), `pg/a${id}`, 'pa'), id).failed();
  await fake.stop();
  assertThat('The healthy run across pages was reported as failed', failed, is(false));
});

it('denies failure when there are no jobs at all', async () => {
  const id = random();
  const fake = new Fake({
    [`/repos/pg/e${id}/actions/runs/${id}/jobs?per_page=100&page=1`]: {
      'jobs': [],
      'total_count': 0
    }
  });
  const failed = await new Run(new Repo(await fake.start(), `pg/e${id}`, 'pe'), id).failed();
  await fake.stop();
  assertThat('The run without jobs was reported as failed', failed, is(false));
});

it('stops paginating once a failed job is found', async () => {
  const id = random();
  const fake = new Fake({
    [`/repos/pg/s${id}/actions/runs/${id}/jobs?per_page=100&page=1`]: {
      'jobs': [
        ...Array.from({ length: 99 }, ok),
        { 'conclusion': 'failure', 'steps': [] }
      ],
      'total_count': 150
    },
    [`/repos/pg/s${id}/actions/runs/${id}/jobs?per_page=100&page=2`]: {
      'jobs': Array.from({ length: 50 }, ok),
      'total_count': 150
    }
  });
  const failed = await new Run(new Repo(await fake.start(), `pg/s${id}`, 'ps'), id).failed();
  await fake.stop();
  assertThat('The failed job was not noticed', failed, is(true));
  assertThat('Extra pages were requested', fake.hits().length, is(1));
});
