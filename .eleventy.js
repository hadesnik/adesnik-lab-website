module.exports = function (eleventyConfig) {
  // Copy static assets straight through to the output: /assets/...
  eleventyConfig.addPassthroughCopy({ "src/assets": "assets" });

  // Take the first n items of an array (e.g. recent publications on the home page).
  eleventyConfig.addFilter("limit", (arr, n) => (arr || []).slice(0, n));

  // Build a canonical link for a publication: the journal / DOI landing page
  // for the paper (falling back to PMID or an explicit url). The direct PDF,
  // when available, is offered separately as its own link (see pub.pdf).
  eleventyConfig.addFilter("pubLink", (pub) => {
    if (!pub) return null;
    if (pub.doi) return `https://doi.org/${pub.doi}`;
    if (pub.pmid) return `https://pubmed.ncbi.nlm.nih.gov/${pub.pmid}/`;
    return pub.url || null;
  });

  // Resolve a research-theme paper reference to its full record in
  // publications.json, so the theme pages cite papers by title only and the
  // authors/journal/DOI/PDF stay in one place. Throws rather than rendering a
  // blank entry, so a mistyped title fails the build instead of shipping.
  eleventyConfig.addFilter("pubByTitle", (publications, title) => {
    const normalize = (s) => (s || "").toLowerCase().replace(/\s+/g, " ").trim();
    const all = [
      ...(publications.published || []),
      ...(publications.preprints || []),
    ];
    const match = all.find((pub) => normalize(pub.title) === normalize(title));
    if (!match) {
      throw new Error(
        `pubByTitle: no publication in publications.json titled "${title}"`
      );
    }
    return match;
  });

  // Escape an author list for HTML and bold one name in it (the trainee on
  // the spotlight page). Output is marked safe by the caller with | safe.
  eleventyConfig.addFilter("boldAuthor", (authors, name) => {
    const esc = (s) =>
      String(s || "")
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;");
    const text = esc(authors);
    return name ? text.split(esc(name)).join(`<strong>${esc(name)}</strong>`) : text;
  });

  // "2026-10-07" -> "October 7, 2026" (parsed as UTC so the day never shifts).
  eleventyConfig.addFilter("readableDate", (iso) =>
    new Date(`${iso}T00:00:00Z`).toLocaleDateString("en-US", {
      year: "numeric",
      month: "long",
      day: "numeric",
      timeZone: "UTC",
    })
  );

  // Year of the build, so the publications page can split papers into rolling
  // "recent" vs "earlier" buckets that re-sort themselves on each rebuild.
  eleventyConfig.addGlobalData("buildYear", () => new Date().getFullYear());

  // Partition a list of {year} records relative to a cutoff year.
  eleventyConfig.addFilter("sinceYear", (arr, year) =>
    (arr || []).filter((item) => item.year >= year)
  );
  eleventyConfig.addFilter("beforeYear", (arr, year) =>
    (arr || []).filter((item) => item.year < year)
  );

  return {
    dir: {
      input: "src",
      output: "_site",
      includes: "_includes",
      data: "_data",
    },
    markdownTemplateEngine: "njk",
    htmlTemplateEngine: "njk",
    templateFormats: ["njk", "md", "html"],
  };
};
