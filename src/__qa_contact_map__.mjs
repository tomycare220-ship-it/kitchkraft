// Temporary QA script: verifies the Contact Us page Google Map section.
export default async function run(page) {
  await page.goto('http://localhost:3000/contact', { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(6000);

  // Dismiss intro / welcome overlays
  await page.evaluate(() => {
    for (const b of document.querySelectorAll('button')) {
      const t = (b.textContent || '').trim();
      if (/skip|enter website|enter site|got it|close/i.test(t) && b.offsetParent !== null) b.click();
    }
  });
  await page.waitForTimeout(800);

  const info = await page.evaluate(() => {
    const section = document.querySelector('[data-testid="contact-company-map-section"]');
    if (!section) return { sectionFound: false, bodyStart: document.body.innerText.slice(0, 400) };
    const iframe = section.querySelector('iframe');
    const links = [...section.querySelectorAll('a')].map((a) => ({ text: a.textContent.trim(), href: a.getAttribute('href'), target: a.getAttribute('target'), rel: a.getAttribute('rel') }));
    const r = iframe ? iframe.getBoundingClientRect() : null;
    return {
      sectionFound: true,
      heading: section.querySelector('h2')?.textContent?.trim(),
      locationText: section.innerText.includes('Jandaha, Vaishali, Bihar'),
      iframe: iframe
        ? {
          title: iframe.getAttribute('title'),
          src: iframe.getAttribute('src'),
          loading: iframe.getAttribute('loading'),
          allowFullScreen: iframe.hasAttribute('allowfullscreen'),
          width: Math.round(r.width),
          height: Math.round(r.height),
          visible: r.width > 0 && r.height > 0,
        }
        : null,
      links,
      // existing contact details preserved?
      existingPhoneStillPresent: document.body.innerText.includes('9431892187') || document.body.innerText.includes('9431892177'),
      existingEmailStillPresent: document.body.innerText.includes('officekitchkraft@gmail.com'),
    };
  });

  return info;
}
