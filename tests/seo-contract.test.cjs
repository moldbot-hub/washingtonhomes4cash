const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const site = "https://washingtonhomes4cash.com";

const pages = {
  "index.html": "/",
  "about.html": "/about",
  "areas.html": "/areas",
  "faq.html": "/faq",
  "foreclosure-help.html": "/foreclosure-help",
  "get-offer.html": "/get-offer",
  "how-it-works.html": "/how-it-works",
  "privacy.html": "/privacy",
  "seller-planning-guide.html": "/seller-planning-guide",
  "terms.html": "/terms",
};

function read(name) {
  return fs.readFileSync(path.join(root, name), "utf8");
}

function attr(html, pattern) {
  const match = html.match(pattern);
  return match ? match[1] : null;
}

test("homepage uses the finalized retarget copy", () => {
  const html = read("index.html");
  assert.equal(attr(html, /<title>(.*?)<\/title>/), "Washington Homes for Cash | Selling After a Fire");
  assert.equal(
    attr(html, /<meta content="([^"]*)" name="description"\/>/),
    "Selling a Washington home for cash after a fire? Compare damage reports, note access restrictions and ask how repairs would affect an offer."
  );
  assert.equal(
    attr(html, /<h1>(.*?)<\/h1>/),
    "What to ask about selling a Washington home for cash after a fire"
  );
  assert.match(
    html,
    /A contractor may have priced the rebuild while the insurer's estimate covers only part of the damage\. Note where the estimates differ and ask whether a buyer would require repairs before closing\./
  );
});

test("indexable pages keep self-canonicals, aligned social tags, and length limits", () => {
  for (const [file, route] of Object.entries(pages)) {
    const html = read(file);
    const title = attr(html, /<title>(.*?)<\/title>/);
    const description = attr(html, /<meta content="([^"]*)" name="description"\/>/);
    const canonical = route === "/" ? `${site}/` : `${site}${route}`;
    assert.ok(title, file);
    assert.ok(description, file);
    assert.ok(title.length <= 60, `${file} title ${title.length}`);
    assert.ok(description.length <= 155, `${file} description ${description.length}`);
    assert.equal(attr(html, /<link href="([^"]+)" rel="canonical"\/>/), canonical, file);
    assert.equal(attr(html, /<meta content="([^"]*)" property="og:title"\/>/), title, file);
    assert.equal(attr(html, /<meta content="([^"]*)" property="og:description"\/>/), description, file);
    assert.equal(attr(html, /<meta content="([^"]*)" property="og:url"\/>/), canonical, file);
    assert.equal(attr(html, /<meta content="([^"]*)" name="twitter:title"\/>/), title, file);
    assert.equal(attr(html, /<meta content="([^"]*)" name="twitter:description"\/>/), description, file);
    assert.match(html, /name="twitter:image"/, file);
    assert.match(html, /content="index, follow" name="robots"/, file);
  }
});

test("JSON-LD parses and does not use invalid Organization properties", () => {
  const files = [...Object.keys(pages), "404.html"];
  for (const file of files) {
    const html = read(file);
    const blocks = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)];
    assert.equal(blocks.length, 1, file);
    const data = JSON.parse(blocks[0][1]);
    assert.equal(data["@context"], "https://schema.org");
    const graph = data["@graph"];
    assert.ok(Array.isArray(graph) && graph.length > 0, file);
    const org = graph.find((node) => node["@type"] === "Organization" && node.name === "Washington Homes 4 Cash");
    assert.ok(org, file);
    assert.equal(org.url, `${site}/`);
    assert.equal("priceRange" in org, false, file);
  }
  const faq = JSON.parse(read("faq.html").match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1]);
  const faqPage = faq["@graph"].find((node) => node["@type"] === "FAQPage");
  assert.ok(faqPage);
  assert.equal(faqPage.mainEntity.length, 6);
});

test("robots.txt and sitemap.xml list every indexable canonical URL", () => {
  const robots = read("robots.txt");
  assert.match(robots, /User-agent: \*/);
  assert.match(robots, /Allow: \//);
  assert.match(robots, /Sitemap: https:\/\/washingtonhomes4cash.com\/sitemap.xml/);

  const sitemap = read("sitemap.xml");
  const locs = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
  const expected = Object.values(pages).map((route) => (route === "/" ? `${site}/` : `${site}${route}`));
  assert.deepEqual(locs.sort(), expected.sort());
  assert.equal(sitemap.includes("/404"), false);
  assert.match(sitemap, /<lastmod>2026-12-23<\/lastmod>/);
});

test("404 page is noindex and has no canonical", () => {
  const html = read("404.html");
  assert.match(html, /content="noindex, follow" name="robots"/);
  assert.equal(html.includes('rel="canonical"'), false);
  assert.ok(attr(html, /<title>(.*?)<\/title>/).length <= 60);
});
