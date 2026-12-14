import { describe, expect, it } from 'vitest';
import { decodeEntities, extractChart, isBlockedHost, isPrivateAddress, robotsAllows } from '@/lib/guitar/linkImport';

describe('isBlockedHost', () => {
  it('blocks chord sites that forbid automated access, including subdomains', () => {
    expect(isBlockedHost('tabs.ultimate-guitar.com')).toBe(true);
    expect(isBlockedHost('ultimate-guitar.com')).toBe(true);
    expect(isBlockedHost('songselect.ccli.com')).toBe(true);
    expect(isBlockedHost('chordify.net')).toBe(true);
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
