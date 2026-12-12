/*! JS Bat 2013 - v1.2 - Eric Grange - www.delphitools.info */
;(function () {
  const imageURL = 'data:image/gif;base64,R0lGODlhMAAwAJECAAAAAEJCQv///////yH/C05FVFNDQVBFMi4wAwEAAAAh+QQJAQACACwAAAAAMAAwAAACdpSPqcvtD6NcYNpbr4Z5ewV0UvhRohOe5UE+6cq0carCgpzQuM3ut16zvRBAH+/XKQ6PvaQyCFs+mbnWlEq0FrGi15XZJSmxP8OTRj4DyWY1lKdmV8fyLL3eXOPn6D3f6BcoOEhYaHiImKi4yNjo+AgZKTl5WAAAIfkECQEAAgAsAAAAADAAMAAAAnyUj6nL7Q+jdCDWicF9G1vdeWICao05ciUVpkrZIqjLwCdI16s+5wfck+F8JOBiR/zZZAJk0mAsDp/KIHRKvVqb2KxTu/Vdvt/nGFs2V5Bpta3tBcKp8m5WWL/z5PpbtH/0B/iyNGh4iJiouMjY6PgIGSk5SVlpeYmZqVkAACH5BAkBAAIALAAAAAAwADAAAAJhlI+py+0Po5y02ouz3rz7D4biSJbmiabq6gCs4B5AvM7GTKv4buby7vsAbT9gZ4h0JYmZpXO4YEKeVCk0QkVUlw+uYovE8ibgaVBSLm1Pa3W194rL5/S6/Y7P6/f8vp9SAAAh+QQJAQACACwAAAAAMAAwAAACZZSPqcvtD6OctNqLs968+w+G4kiW5omm6ooALeCusAHHclyzQs3rOz9jAXuqIRFlPJ6SQWRSaIQOpUBqtfjEZpfMJqmrHIFtpbGze2ZywWu0aUwWEbfiZvQdD4sXuWUj7gPos1EAACH5BAkBAAIALAAAAAAwADAAAAJrlI+py+0Po5y02ouz3rz7D4ZiCIxUaU4Amjrr+rDg+7ojXTdyh+e7kPP0egjabGg0EIVImHLJa6KaUam1aqVynNNsUvPTQjO/J84cFA3RzlaJO2495TF63Y7P6/f8vv8PGCg4SFhoeIg4UQAAIfkEBQEAAgAsAAAAADAAMAAAAnaUj6nL7Q+jXGDaW6+GeXsFdFL4UaITnuVBPunKtHGqwoKc0LjN7rdes70QQB/v1ykOj72kMghbPpm51pRKtBaxoteV2SUpsT/Dk0Y+A8lmNZSnZlfH8iy93lzj5+g93+gXKDhIWGh4iJiouMjY6PgIGSk5eVgAADs=';
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const batCount = 5;
  let stopFlying = [];

  function nextPosition(position, viewportSize) {
    return Math.max(Math.min(position + (Math.random() - 0.5) * 400, viewportSize - 50), 50);
  }

  function createBat() {
    const bat = document.createElement('div');
    const image = document.createElement('img');
    bat.className = 'halloween-bat';
    bat.setAttribute('aria-hidden', 'true');
    Object.assign(bat.style, {
      position: 'fixed',
      left: '0',
      top: '0',
      opacity: '0',
      pointerEvents: 'none',
    });
    image.alt = '';
    image.src = imageURL;
    bat.append(image);
    document.body.append(bat);

    let x = window.innerWidth * Math.random();
    let y = window.innerHeight * Math.random();
    let visible = false;
    let timer = setTimeout(fly, Math.random() * 3000);

    function fly() {
      const nextX = nextPosition(x, window.innerWidth);
      const nextY = nextPosition(y, window.innerHeight);
      const duration = Math.max(16, 5 * Math.hypot(nextX - x, nextY - y));
      bat.style.opacity = visible ? '1' : '0';
      bat.style.transition = `${duration}ms linear`;
      bat.style.transform = `translate(${nextX}px, ${nextY}px)`;
      image.style.transform = x > nextX ? '' : 'scaleX(-1)';
      x = nextX;
      y = nextY;
      visible = true;
      timer = setTimeout(fly, duration);
    }

    return () => {
      clearTimeout(timer);
      bat.remove();
    };
  }

  function updateBats() {
    if (motion.matches || document.hidden) {
      stopFlying.forEach(stop => stop());
      stopFlying = [];
    } else if (!stopFlying.length) {
      stopFlying = Array.from({length: batCount}, createBat);
    }
  }

  motion.addEventListener('change', updateBats);
  document.addEventListener('visibilitychange', updateBats);
  updateBats();
})();
