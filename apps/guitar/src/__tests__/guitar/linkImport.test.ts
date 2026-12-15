import { describe, expect, it } from 'vitest';
import { decodeEntities, extractChart, isBlockedHost, isPrivateAddress, robotsAllows, robotsRuleMatches } from '@/lib/guitar/linkImport';

describe('isBlockedHost', () => {
  it('blocks chord sites that forbid automated access, including subdomains', () => {
    expect(isBlockedHost('tabs.ultimate-guitar.com')).toBe(true);
    expect(isBlockedHost('ultimate-guitar.com')).toBe(true);
    expect(isBlockedHost('songselect.ccli.com')).toBe(true);
    expect(isBlockedHost('chordify.net')).toBe(true);
    expect(isBlockedHost('acordes.lacuerda.net')).toBe(true);
  });

  it('allows other sites and look-alikes', () => {
    expect(isBlockedHost('example.org')).toBe(false);
    expect(isBlockedHost('notultimate-guitar.com')).toBe(false);
  });
});

describe('robotsAllows', () => {
  it('allows everything without rules', () => {
    expect(robotsAllows('', '/chords/1')).toBe(true);
  });

  it('applies the * group', () => {
    const txt = 'User-agent: *\nDisallow: /private\n';
    expect(robotsAllows(txt, '/private/song')).toBe(false);
    expect(robotsAllows(txt, '/public/song')).toBe(true);
  });

  it('honours Disallow: / for everyone', () => {
    expect(robotsAllows('User-agent: *\nDisallow: /', '/anything')).toBe(false);
  });

  it('lets the longest rule win, Allow on ties', () => {
    const txt = 'User-agent: *\nDisallow: /songs\nAllow: /songs/free\n';
    expect(robotsAllows(txt, '/songs/free/1')).toBe(true);
    expect(robotsAllows(txt, '/songs/paid/1')).toBe(false);
  });

  it('supports wildcards and end anchors', () => {
    const txt = 'User-agent: *\nDisallow: /*.pdf$\n';
    expect(robotsAllows(txt, '/files/chart.pdf')).toBe(false);
    expect(robotsAllows(txt, '/files/chart.pdf?x=1')).toBe(true);
  });

  it('prefers a group naming our agent', () => {
    const txt = 'User-agent: *\nDisallow: /\n\nUser-agent: WSMGuitarImport\nAllow: /\n';
    expect(robotsAllows(txt, '/song')).toBe(true);
  });

  it('treats an empty Disallow as allow-all and groups shared agents', () => {
    const txt = 'User-agent: googlebot\nUser-agent: *\nDisallow:\n';
    expect(robotsAllows(txt, '/song')).toBe(true);
  });
});

describe('extractChart', () => {
  it('picks the <pre> block with the most chords', () => {
    const html = `<html><head><title>Doxology &amp; More</title></head><body>
      <pre>npm install something</pre>
      <pre><b>G</b>        D       G       C
Praise God from whom all blessings flow
G          Em      D    G
Praise him all creatures here below</pre></body></html>`;
    const r = extractChart(html, 'text/html; charset=utf-8')!;
    expect(r.title).toBe('Doxology & More');
    expect(r.text).toContain('Praise God from whom');
    expect(r.text).toContain('G        D       G       C');
  });

  it('reads plain-text and ChordPro files directly', () => {
    const r = extractChart('{title: X}\n[G]One [C]two [D]three', 'text/plain')!;
    expect(r.text).toContain('[G]One');
  });

  it('returns null when there is no chart', () => {
    expect(extractChart('<html><body><p>Hello world</p></body></html>', 'text/html')).toBeNull();
    expect(extractChart('just words', 'text/plain')).toBeNull();
  });

  it('ignores scripts', () => {
    expect(extractChart('<script>var x = "<pre>G C D G</pre>"</script>', 'text/html')).toBeNull();
  });
});

describe('decodeEntities', () => {
  it('decodes named and numeric entities', () => {
    expect(decodeEntities('A &amp; B &#39;c&#39; &#x2019; &nbsp;x &unknown;')).toBe("A & B 'c' ’  x &unknown;");
  });
});

describe('isPrivateAddress', () => {
  it('flags internal addresses', () => {
    for (const ip of ['127.0.0.1', '10.1.2.3', '172.16.0.1', '192.168.1.1', '169.254.169.254', '0.0.0.0', '::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '100.64.0.1']) {
      expect(isPrivateAddress(ip)).toBe(true);
    }
  });

  it('allows public addresses', () => {
    for (const ip of ['8.8.8.8', '151.101.1.69', '2606:4700::1111']) expect(isPrivateAddress(ip)).toBe(false);
  });
});

describe('isPrivateAddress: IPv6 forms that carry an IPv4 address', () => {
  it('unwraps mapped, compatible, NAT64 and 6to4 addresses', () => {
    for (const ip of [
      '::ffff:127.0.0.1',
      '::ffff:7f00:1',
      '0:0:0:0:0:ffff:a9fe:a9fe', // 169.254.169.254
      '::127.0.0.1',
      '::',
      '::1',
      '64:ff9b::10.0.0.1',
      '64:ff9b::a00:1',
      '64:ff9b:1::8.8.8.8',
      '2002:7f00:1::',
      '2002:c0a8:101::1', // 192.168.1.1
      '2001:0:4136:e378::1', // Teredo
      '2001:db8::1',
      'fe80::1%eth0',
      'fd12:3456::1',
      'ff02::1',
      '100.64.0.1',
      '198.18.0.1',
      '0.1.2.3',
      'not an ip',
      '1:2:3:4:5:6:7:8:9',
    ]) {
      expect(isPrivateAddress(ip), ip).toBe(true);
    }
  });

  it('allows public addresses in those forms', () => {
    for (const ip of ['::ffff:8.8.8.8', '64:ff9b::808:808', '2002:808:808::1', '2606:4700::1111', '2a00:1450:4001:80b::200e']) {
      expect(isPrivateAddress(ip), ip).toBe(false);
    }
  });
});

describe('robots matching on hostile input', () => {
  it('matches wildcards like the regex version did', () => {
    expect(robotsRuleMatches('/a*b*c', '/axxbyyc/zzz')).toBe(true);
    expect(robotsRuleMatches('/a*b*c$', '/axxbyyc/zzz')).toBe(false);
    expect(robotsRuleMatches('/a*b*c$', '/axxbyyc')).toBe(true);
    expect(robotsRuleMatches('/*.pdf$', '/files/x.pdf')).toBe(true);
    expect(robotsRuleMatches('/*.pdf$', '/files/x.pdf?y')).toBe(false);
    expect(robotsRuleMatches('/private', '/public')).toBe(false);
    expect(robotsRuleMatches('*', '/anything')).toBe(true);
  });

  it('stays fast on patterns built to backtrack', () => {
    const rules = Array.from({ length: 5000 }, () => `Disallow: /${'*a'.repeat(120)}b`).join('\n');
    const started = Date.now();
    robotsAllows(`User-agent: *\n${rules}`, `/${'a'.repeat(5000)}`);
    expect(Date.now() - started).toBeLessThan(500);
  });

  it('stays fast on HTML with unclosed tags', () => {
    const html = '<pre>'.repeat(50_000) + '<script>'.repeat(50_000) + '<title>'.repeat(20_000);
    const started = Date.now();
    expect(extractChart(html, 'text/html')).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
  });

  it('stays fast on stray < characters and many script blocks', () => {
    const lt = '<'.repeat(200_000);
    const scripts = '<script>x</script><b>'.repeat(30_000) + '<style>';
    for (const html of [`<pre>${lt}</pre>`, lt, scripts]) {
      const started = Date.now();
      extractChart(html, 'text/html');
      expect(Date.now() - started).toBeLessThan(1000);
    }
  });

  it('still strips tags and keeps line breaks', () => {
    const html = '<pre>G<br>Amazing <b>grace</b> how sweet<br/>C  D\nthe sound<script>G C D</script></pre>';
    expect(extractChart(html, 'text/html')?.text).toBe('G\nAmazing grace how sweet\nC  D\nthe sound\n');
  });
});
