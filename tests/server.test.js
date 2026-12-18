'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync, spawnSync } = require('node:child_process');
const source = path.resolve(__dirname, '..', 'local-github-mcp.js');
const tools = ['status', 'diff', 'commit', 'push', 'pull', 'checkout', 'branch_list', 'log',
    'cherrypick', 'conflict_hunks', 'conflict_detail', 'conflict_resolve', 'cherrypick_abort'];
const writeFlags = ['COMMIT', 'CHERRYPICK', 'RESOLVE', 'ABORT', 'PUSH', 'PULL', 'CHECKOUT'];
const confirmed = { confirm: true };
const fake = 'dummy-secret-for-isolation';
const rpc = (method, params) => ({ jsonrpc: '2.0', id: 1, method, params });
function fixture(t) {
    const dir = fs.mkdtempSync(path.join(path.dirname(source), '.test-'));
    t.after(() => fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
    const repo = path.join(dir, 'test repo');
    fs.mkdirSync(repo);
    const env = { HOME: dir, USERPROFILE: dir, XDG_CONFIG_HOME: dir, GIT_CONFIG_NOSYSTEM: '1' };
    for (const key of ['PATH', 'SystemRoot', 'WINDIR', 'TEMP', 'TMP', 'ComSpec']) {
        if (process.env[key]) env[key] = process.env[key];
    }
    const file = f => path.join(repo, f);
    function write(f, data) {
        fs.mkdirSync(path.dirname(file(f)), { recursive: true });
        fs.writeFileSync(file(f), data);
    }
    const read = f => fs.readFileSync(file(f), 'utf8').replaceAll('\r\n', '\n');
    const git = (...args) => execFileSync('git', args, { cwd: repo, env, encoding: 'utf8', stdio: 'pipe' }).trimEnd();
    const head = () => git('rev-parse', 'HEAD');
    const commit = msg => { git('add', '-A'); git('commit', '-q', '-m', msg); return head(); };
    git('init', '-q', '-b', 'main');
    git('config', 'user.name', 'Test');
    git('config', 'user.email', 'test@example.invalid');
    git('config', 'core.autocrlf', 'false');
    write('a.txt', 'original\n');
    write('vault/hidden.txt', 'PRIVATE_BODY\n');
    write('nested/vault/data', 'PRIVATE_BODY\n');
    write('deep/safe/file', 'PRIVATE_BODY\n');
    commit('baseline');
    const server = path.join(dir, 'local-github-mcp.js');
    fs.copyFileSync(source, server);
    const config = (flags = [], extra = '') => fs.writeFileSync(path.join(dir, '.env.local'),
        ['GIT_REPO_PATH=' + repo, 'GIT_MCP_ALLOWED_HOSTS=github.example.invalid',
            ...flags.map(flag => 'GIT_MCP_ALLOW_' + flag + '=true'), extra].join('\n'));
    config();
    // Observe real child environments. Simulate only the transport commands,
    // so even a successful permission check cannot contact a remote.
    const shim = path.join(dir, 'observe.cjs');
    const audit = path.join(dir, 'audit');
    fs.writeFileSync(shim, [
        "const cp = require('node:child_process'), fs = require('node:fs'), original = cp.execFile;",
        "cp.execFile = (exe, args, opts, cb) => {",
        "  let command = 2;",
        "  while (args[command] === '-c') command += 2;",
        "  const op = ['push', 'pull', 'fetch'].includes(args[command]) ? args[command] : undefined;",
        "  const leaked = Object.keys(opts.env).some(k => /TOKEN|PASSWORD|_PAT|ASKPASS|GIT_CONFIG_|GIT_SSH_COMMAND|GIT_EXTERNAL_DIFF|GIT_PAGER/i.test(k));",
        "  fs.appendFileSync(__dirname + '/audit', JSON.stringify({leaked, op, args, protocol:opts.env.GIT_ALLOW_PROTOCOL, shell:opts.shell}) + '\\n');",
        "  if (op) return original(process.execPath, ['-e', ''], opts, cb);",
        "  return original(exe, args, opts, cb);",
        "};"
    ].join('\n'));
    const run = input => spawnSync(process.execPath, ['--require', shim, server], {
        cwd: dir, encoding: 'utf8', input, timeout: 60000, maxBuffer: 4 * 1024 * 1024,
        env: { ...env, GITHUB_ENTERPRISE_PAT: fake, GH_TOKEN: fake, GITHUB_TOKEN: fake, CUSTOM_PASSWORD: fake,
            GIT_CONFIG_COUNT: '1', GIT_CONFIG_KEY_0: 'core.hooksPath', GIT_CONFIG_VALUE_0: '.git/hooks',
            GIT_ASKPASS: fake, SSH_ASKPASS: fake, GIT_EXTERNAL_DIFF: fake, GIT_PAGER: fake, GIT_SSH_COMMAND: fake,
            GIT_MCP_ALLOW_COMMIT: 'true' }
    });
    function batch(...requests) {
        const p = run(requests.map(r => typeof r === 'string' ? r : JSON.stringify(r)).join('\n') + '\n');
        assert.equal(p.status, 0, p.stderr);
        assert.equal(p.stderr, '');
        assert.ok(!p.stdout.includes(fake));
        return p.stdout.trim().split('\n').map(s => JSON.parse(s));
    }
    const call = (name, args = {}) => {
        const [response] = batch(rpc('tools/call', { name: 'git_' + name, arguments: args }));
        assert.ok(response.result, JSON.stringify(response));
        const body = response.result.content[0].text;
        if (response.result.isError) return { error: body };
        try { return JSON.parse(body); } catch { return body; }
    };
    const events = () => fs.readFileSync(audit, 'utf8').trim().split('\n').map(s => JSON.parse(s));
    return { repo, env, file, write, read, git, head, commit, config, run, batch, call, events };
}
const denied = response => assert.ok(response.error, JSON.stringify(response).slice(0, 300));
const status = (response, expected) => assert.equal(response.status, expected, JSON.stringify(response).slice(0, 500));

test('stdio registration, malformed input and strict read-only defaults', t => {
    const f = fixture(t);
    const { call, batch, git, head, config, run } = f;
    const before = head();
    const [init, ping, list, bad, invalid, unknown] = batch(rpc('initialize'), rpc('ping'), rpc('tools/list'),
        '{', [], rpc('other'));
    assert.deepEqual(init.result.serverInfo, { name: 'local-github-mcp', version: '1.0.0' });
    assert.deepEqual(ping.result, {});
    assert.deepEqual(list.result.tools.map(v => v.name), tools.map(n => 'git_' + n));
    assert.deepEqual([bad, invalid, unknown].map(r => r.error.code), [-32700, -32600, -32601]);
    assert.equal(call('status').head, before);
    assert.equal(call('log', { count: 1 })[0].message, 'baseline');
    assert.match(call('branch_list'), /main/);
    const writes = { commit: { files: ['a.txt'], message: 'test' }, cherrypick: { commit: before },
        conflict_resolve: {}, cherrypick_abort: {}, push: {}, pull: {}, checkout: { branch: 'main' } };
    for (const [name, args] of Object.entries(writes)) assert.match(call(name, { ...args, ...confirmed }).error, /Disabled/);
    config(writeFlags);
    for (const [name, args] of Object.entries(writes)) {
        denied(call(name, args));
        denied(call(name, { ...args, confirm: 'true' }));
    }
    assert.equal(head(), before);
    assert.equal(git('status', '--porcelain'), '');
    for (const bad of ['GIT_MCP_ALLOW_COMMIT=yes', 'GIT_MCP_ALLOW_PULL=TRUE', 'GIT_MCP_ALLOW_PUSH=false\nGIT_MCP_ALLOW_PUSH=true',
        'GIT_MCP_EXCLUDED_FOLDERS=abc,ABC', 'GIT_MCP_EXCLUDED_FOLDERS=../vault', 'GIT_MCP_EXCLUDED_FOLDERS=/vault']) {
        config([], bad);
        assert.equal(run('').status, 1);
    }
});

test('commit permission, hook suppression, env isolation and selected paths', t => {
    const { git, head, file, write, config, call, events, read, env } = fixture(t);
    write('.git/hooks/pre-commit', '#!/bin/sh\necho "\u0024GITHUB_TOKEN" > observed\nexit 1\n');
    fs.chmodSync(file('.git/hooks/pre-commit'), 0o755);
    assert.throws(() => execFileSync('git', ['hook', 'run', 'pre-commit'], {
        cwd: file('.'), stdio: 'pipe', env: { ...env, GITHUB_TOKEN: fake }
    }));
    assert.equal(read('observed'), fake + '\n');
    fs.unlinkSync(file('observed'));
    write('a.txt', 'changed\n');
    write('vault/hidden.txt', 'staged secret\n');
    git('add', 'vault/hidden.txt');
    config(['COMMIT'], 'GIT_MCP_EXCLUDED_FOLDERS=vault');
    const args = { ...confirmed, message: 'selected', files: ['a.txt'] };
    denied(call('commit', { ...args, files: ['vault/hidden.txt'] }));
    denied(call('commit', { ...args, message: fake }));
    denied(call('cherrypick', { ...confirmed, commit: head() }));
    status(call('commit', args), 'committed');
    assert.equal(git('diff', '--cached', '--name-only'), 'vault/hidden.txt');
    assert.equal(git('show', '--format=', '--name-only', 'HEAD'), 'a.txt');
    assert.ok(!fs.existsSync(file('observed')));
    assert.ok(events().every(e => !e.leaked && e.shell === false && e.args.includes('core.hooksPath=/dev/null')));
});


const exclude = 'GIT_MCP_EXCLUDED_FOLDERS=vault,deep/safe';
test('exclusions before patches, path safety, typed arguments and bulk operations', t => {
    const { call, git, config, write, file, read } = fixture(t);
    config(writeFlags, exclude);
    for (const name of ['vault/hidden.txt', 'nested/vault/data', 'deep/safe/file', 'vault/new']) {
        write(name, 'PRIVATE_BODY_CHANGED\n');
    }
    write('file space.txt', 'public\n');
    git('add', 'vault/hidden.txt', 'file space.txt');
    write('a.txt', 'visible\n' + fake + '\n');
    for (const response of [call('status'), call('diff'), call('diff', { staged: true })]) {
        const text = JSON.stringify(response);
        assert.doesNotMatch(text, /PRIVATE_BODY|hidden\.txt|vault\/new|nested\/vault|deep\/safe\/file/);
        assert.match(text, /a.txt|file space.txt/);
    }
    assert.match(call('diff', { path: 'a.txt' }), /visible/);
    for (const bad of ['../a.txt', '/a', 'C:\\a', 'a.txt:stream', 'vault/hidden.txt', 'VAULT/new',
        'nested/vault/data', 'deep/safe/file', ':(glob)**', '--exec=x', '.git/config', 'a\nb', '', true]) {
        denied(call('diff', { path: bad }));
    }
    for (const [name, args] of [['diff', { staged: 1 }], ['log', { count: 101 }], ['status', { cwd: '/' }],
        ['conflict_hunks', { offset: -1 }], ['cherrypick', { commit: '--help', ...confirmed }],
        ['checkout', { branch: 'main', ...confirmed }], ['pull', confirmed]]) denied(call(name, args));
    fs.symlinkSync(file('vault'), file('link'), 'junction');
    denied(call('diff', { path: 'link/hidden.txt' }));
    denied(call('commit', { ...confirmed, files: ['link/hidden.txt'], message: 'no' }));
    assert.equal(read('deep/safe/file'), 'PRIVATE_BODY_CHANGED\n');
});

test('remote policy, isolated push/pull arguments and local checkout', t => {
    const { call, git, config, events, write, read, commit, head } = fixture(t);
    git('branch', 'other');
    config(['CHECKOUT']);
    denied(call('checkout', { ...confirmed, branch: '--help' }));
    assert.match(call('checkout', { ...confirmed, branch: 'other' }), /Switched/);
    assert.equal(git('branch', '--show-current'), 'other');
    const host = 'github.example.invalid';
    const https = 'https://' + host + '/owner/repo.git';
    const set = url => git('config', 'remote.origin.url', url);
    config(['PUSH']);
    for (const url of ['file:///tmp/bad', 'ext::test', 'https://evil.' + host + '/x/y', 'http://' + host + '/x/y',
        'https://user:' + fake + '@' + host + '/x/y', https + '?foo', 'ssh://user@' + host + '/x/y',
        'git@' + host + ':../x', 'git@' + host + '.bad:x/y', 'https://' + host + ':8080/x/y']) {
        set(url);
        denied(call('push', confirmed));
    }
    set(https);
    denied(call('push', { ...confirmed, remote: '--all' }));
    denied(call('push', { ...confirmed, branch: '--force' }));
    denied(call('pull', confirmed));
    git('config', 'url.https://elsewhere.invalid/.insteadOf', 'https://');
    denied(call('push', confirmed));
    git('config', '--unset', 'url.https://elsewhere.invalid/.insteadOf');
    git('config', 'remote.origin.pushurl', 'file:///bad');
    denied(call('push', confirmed));
    git('config', '--unset', 'remote.origin.pushurl');
    assert.ok(!events().some(e => e.op));
    status(call('push', confirmed), 'pushed');
    config(['PULL'], 'GIT_MCP_ALLOWED_PROTOCOLS=ssh');
    denied(call('pull', confirmed));
    denied(call('push', confirmed));
    git('switch', '-qc', 'incoming');
    write('a.txt', 'fetched content\n');
    const incoming = commit('incoming update');
    git('switch', '-q', 'other');
    // Supply the simulated fetch result. The server runs the real local merge.
    write('.git/FETCH_HEAD', incoming + '\t\tbranch other\n');
    for (const url of ['git@' + host + ':org/project.git', 'ssh://git@' + host + '/org/project']) {
        set(url);
        status(call('pull', confirmed), 'pulled');
        assert.equal(head(), incoming);
        assert.equal(read('a.txt'), 'fetched content\n');
    }
    const sent = events().filter(e => e.op);
    assert.deepEqual(sent.map(e => e.protocol), ['https', 'ssh', 'ssh']);
    assert.ok(sent[0].args.includes('--no-force') && sent[0].args.includes('refs/heads/other:refs/heads/other'));
    assert.deepEqual(sent.map(e => e.op), ['push', 'fetch', 'fetch']);
    assert.ok(sent[1].args.includes('refs/heads/other'));
    const merges = events().filter(e => e.args.includes('merge'));
    assert.equal(merges.length, 2);
    for (const event of merges) {
        assert.ok(event.args.includes('--ff-only') && event.args.includes('--no-overwrite-ignore'));
        assert.equal(event.protocol, 'none');
    }
});

test('clean, mixed and excluded-only cherry-picks', t => {
    const { call, git, config, write, read, commit, head, events } = fixture(t);
    git('switch', '-qc', 'topic');
    write('a.txt', 'updated\n');
    const normal = commit('normal');
    write('vault/hidden.txt', 'PRIVATE_BODY_CHANGED\n');
    const hidden = commit('hidden');
    write('new.txt', 'hello\n');
    write('nested/vault/data', 'PRIVATE_BODY_CHANGED\n');
    const mixed = commit('mixed');
    git('switch', '-q', 'main');
    config(['CHERRYPICK'], exclude);
    const pick = hash => call('cherrypick', { ...confirmed, commit: hash });
    const initial = head();
    status(pick(normal.slice(0, 12).toUpperCase()), 'committed');
    assert.notEqual(head(), initial);
    const after = head();
    status(pick(hidden), 'skipped_excluded_only');
    assert.equal(head(), after);
    status(pick(mixed), 'committed');
    assert.equal(read('new.txt'), 'hello\n');
    assert.equal(read('nested/vault/data'), 'PRIVATE_BODY\n');
    assert.equal(read('vault/hidden.txt'), 'PRIVATE_BODY\n');
    assert.ok(events().every(e => !e.op));
});

const handler = "button.addEventListener('click', () => {";
const overlap = (body, suffix = 'base();') =>
    [handler, ...body, '});', 'one();', 'two();', 'three();', 'four();', suffix, ''].join('\n');
function conflict(t, { addition = false, large = false, complex = false } = {}) {
    const f = fixture(t);
    const { git, commit, write, head, config, call } = f;
    const prefix = large ? Array.from({ length: 30000 }, (_, i) => 'line ' + i + '\n').join('') : '';
    const base = ['const a = 1;', 'show(a);'];
    write('a.txt', prefix + overlap(base));
    commit('base');
    git('switch', '-qc', 'topic');
    const incoming = complex ? ['const a = 1;', 'const b = 3;', 'show(a + b);'] :
        ['const b = 3;', 'show(b);'];
    write('a.txt', prefix + overlap(incoming));
    if (addition) write('new file.txt', 'new data\n');
    const target = commit('incoming');
    git('switch', '-q', 'main');
    const ours = complex ? ['const local = 2;', 'log(local);', 'show(local);'] :
        ['const a = 2;', 'show(a * 2);'];
    write('a.txt', prefix + overlap(ours, 'ours();'));
    const original = commit('ours');
    config(['CHERRYPICK', 'RESOLVE'], exclude);
    const pick = () => call('cherrypick', { ...confirmed, commit: target });
    status(pick(), 'conflict');
    assert.equal(head(), original);
    return { ...f, pick, original, expected: prefix + overlap(incoming, 'ours();') };
}

test('large conflict preserves one event handler, non-overlap, unstaged and untracked files', t => {
    const { call, read, git, head, original, expected, config, pick, events } =
        conflict(t, { addition: true, large: true });
    const hunks = call('conflict_hunks', { limit: 1, contextLines: 1 });
    assert.equal(hunks.totalHunks, 1);
    assert.ok(JSON.stringify(hunks).length < 1024);
    denied(call('conflict_detail'));
    config(['CHERRYPICK'], exclude);
    denied(call('conflict_resolve', confirmed));
    config(['RESOLVE'], exclude);
    const resolved = call('conflict_resolve', confirmed);
    status(resolved, 'resolved_unstaged');
    assert.equal(read('a.txt').split(handler).length, 2);
    assert.ok(read('a.txt') === expected);
    assert.equal(head(), original);
    assert.equal(git('diff', '--cached', '--name-only'), '');
    assert.equal(git('diff', '--name-only'), 'a.txt');
    assert.equal(git('ls-files', '-o', '--exclude-standard'), 'new file.txt');
    assert.deepEqual(call('status').cherryPickNewFiles, ['new file.txt']);
    git('restore', '--', 'a.txt');
    config(['CHERRYPICK', 'COMMIT'], exclude);
    denied(pick());
    assert.equal(read('new file.txt'), 'new data\n');
    const args = { ...confirmed, message: 'addition', files: ['new file.txt'] };
    denied(call('commit', args));
    status(call('commit', { ...args, includeCherryPickNewFiles: true }), 'committed');
    assert.equal(git('status', '--porcelain'), '');
    assert.ok(!events().some(e => e.op));
});

test('manual validation, omitted declaration, successful hunks, rollback, retry and abort', t => {
    const { call, git, read, config, head, original, pick } = conflict(t, { complex: true });
    status(call('conflict_resolve', confirmed), 'manual_required');
    const detail = call('conflict_detail');
    const { contentHash, hunks } = call('conflict_hunks');
    assert.match(detail.theirs, /const b/);
    const resolve = item => call('conflict_resolve', { ...confirmed, strategy: 'manual',
        resolutions: [{ expectedHash: contentHash, ...item }] });
    const hunk = content => resolve({ action: 'hunks', hunks: [{ id: hunks[0].id, content }] });
    status(resolve({ action: 'write', content: detail.theirs }), 'manual_validation_failed');
    const omitted = hunk(hunks[0].theirs.replace('const b = 3;', ''));
    status(omitted, 'theirs_omitted');
    assert.match(JSON.stringify(omitted.omittedFiles), /const b/);
    assert.equal(read('a.txt'), detail.workingTree);
    status(hunk(hunks[0].theirs), 'resolved_unstaged');
    assert.match(read('a.txt'), /const b/);
    assert.equal(head(), original);
    git('restore', '--', 'a.txt');
    assert.equal(call('status').stalePendingRecord, true);
    const retry = pick();
    status(retry, 'conflict');
    assert.equal(retry.stalePendingRecordCleared, true);
    denied(call('cherrypick_abort', confirmed));
    config(['ABORT'], exclude);
    status(call('cherrypick_abort', confirmed), 'aborted');
    assert.equal(head(), original);
    assert.equal(git('status', '--porcelain'), '');
});

test('hidden conflict and externally modified conflict cannot be read or overwritten by writes', t => {
    const { call, write, read, config } = conflict(t);
    config(writeFlags, 'GIT_MCP_EXCLUDED_FOLDERS=a.txt');
    assert.deepEqual(call('status').conflicts, []);
    assert.equal(call('diff'), '');
    for (const tool of ['conflict_hunks', 'conflict_detail']) {
        denied(call(tool));
        denied(call(tool, { path: 'a.txt' }));
    }
    denied(call('conflict_resolve', confirmed));
    denied(call('cherrypick_abort', confirmed));
    config(writeFlags);
    write('a.txt', 'edited outside\n');
    denied(call('conflict_resolve', confirmed));
    denied(call('cherrypick_abort', confirmed));
    assert.equal(read('a.txt'), 'edited outside\n');
});

test('moves out of excluded folders are blocked before patch generation and picking', t => {
    const { git, config, call, commit, read, events } = fixture(t);
    config(['CHERRYPICK'], exclude);
    git('switch', '-qc', 'moving');
    git('mv', 'vault/hidden.txt', 'public.txt');
    denied(call('diff', { staged: true }));
    denied(call('diff', { staged: true, path: 'public.txt' }));
    assert.ok(events().filter(e => e.args.includes('diff')).every(e => e.args.includes('--name-status')));
    const target = commit('move');
    git('switch', '-q', 'main');
    denied(call('cherrypick', { ...confirmed, commit: target }));
    assert.equal(read('vault/hidden.txt'), 'PRIVATE_BODY\n');
});

test('clean preview disagreement stops before commit with manual_review_required', t => {
    const { git, config, call, commit, write, head, read } = fixture(t);
    config(['CHERRYPICK']);
    write('.gitattributes', 'a.txt merge=union\n');
    commit('attributes');
    git('switch', '-qc', 'incoming');
    write('a.txt', 'theirs\n');
    const target = commit('incoming');
    git('switch', '-q', 'main');
    write('a.txt', 'mine\n');
    const before = commit('ours');
    status(call('cherrypick', { ...confirmed, commit: target }), 'manual_review_required');
    assert.equal(head(), before);
    assert.equal(read('a.txt'), 'mine\n');
    assert.equal(git('status', '--porcelain'), '');
});

test('copy-only startup, example policy and private-file ignore rules', t => {
    const { file, env, repo, git } = fixture(t);
    const folder = path.dirname(repo);
    const example = fs.readFileSync(path.join(path.dirname(source), '.env.example'), 'utf8');
    fs.writeFileSync(path.join(folder, '.env.local'), example.replace(/^GIT_REPO_PATH=.*$/m, 'GIT_REPO_PATH=' + repo));
    const input = [rpc('ping'), rpc('tools/call', { name: 'git_status' }),
        rpc('tools/call', { name: 'git_push', arguments: confirmed })].map(v => JSON.stringify(v)).join('\n') + '\n';
    const replies = execFileSync(process.execPath, [path.join(folder, 'local-github-mcp.js')], {
        cwd: folder, env, input, encoding: 'utf8'
    }).trim().split('\n').map(line => JSON.parse(line).result);
    assert.deepEqual(replies[0], {});
    assert.equal(JSON.parse(replies[1].content[0].text).branch, 'main');
    assert.match(replies[2].content[0].text, /Disabled/);
    fs.copyFileSync(path.join(path.dirname(source), '.gitignore'), file('.gitignore'));
    assert.deepEqual(git('check-ignore', '.env.local', '.env.production', '.env.example', 'client.key', 'trace.log')
        .split(/\r?\n/), ['.env.local', '.env.production', 'client.key', 'trace.log']);
});
