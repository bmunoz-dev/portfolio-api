import { renderContactEmail } from './contact-email.js';

const at = new Date('2026-11-30T21:24:00Z'); // 16:24 in Bogotá
const msg = {
  name: 'Laura Gómez',
  email: 'laura@empresa.co',
  message: 'Hola Bayrol,\ntenemos una vacante backend.',
};

describe('renderContactEmail', () => {
  it('shows the name, the email, the Bogotá time and the message', () => {
    const { html, text } = renderContactEmail(msg, at);
    expect(html).toContain('Laura Gómez');
    expect(html).toContain('laura@empresa.co');
    expect(html).toMatch(/30 nov(\.|) 2026 · 16:24 \(COT\)/);
    expect(html).toContain('Hola Bayrol,<br>tenemos una vacante backend.');
    expect(text).toContain('Laura Gómez <laura@empresa.co>');
    expect(text).toContain('Hola Bayrol,\ntenemos una vacante backend.');
  });

  it('offers a reply link to the visitor', () => {
    const { html } = renderContactEmail(msg, at);
    expect(html).toContain(
      'href="mailto:laura@empresa.co?subject=Re%3A%20tu%20mensaje%20en%20mi%20portafolio"',
    );
    expect(html).toContain('RESPONDER A LAURA');
  });

  it('escapes everything the visitor typed', () => {
    const { html } = renderContactEmail(
      {
        name: '<img src=x onerror=alert(1)>',
        email: 'a@b.co',
        message: '<script>x()</script> & "q"',
      },
      at,
    );
    expect(html).not.toContain('<script>');
    expect(html).not.toContain('<img src=x');
    expect(html).toContain(
      '&lt;script&gt;x()&lt;/script&gt; &amp; &quot;q&quot;',
    );
  });
});
