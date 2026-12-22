(function () {
  const config = window.ACEYA_REVIEWS_CONFIG;
  if (!config || !window.supabase) return;
  const client = window.supabase.createClient(config.url, config.key);

  const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  }[char]));

  const stars = (rating) => '★'.repeat(Number(rating)) + '☆'.repeat(5 - Number(rating));
  const safeProjectUrl = (value) => {
    try {
      const url = new URL(value);
      return ['http:', 'https:'].includes(url.protocol) ? url.href : '';
    } catch { return ''; }
  };

  async function loadReviews() {
    const list = document.getElementById('reviewsList');
    if (!list) return;
    const { data, error } = await client
      .from('client_reviews')
      .select('id, client_name, service, rating, feedback, project_url, created_at')
      .eq('status', 'published')
      .order('created_at', { ascending: false })
      .limit(12);

    if (error || !data || !data.length) {
      list.innerHTML = '<p class="reviews-empty">Client feedback will appear here as reviews come in.</p>';
      return;
    }

    list.innerHTML = data.map((review) => {
      const projectUrl = safeProjectUrl(review.project_url || '');
      const projectLink = projectUrl
        ? '<a class="review-project-link" href="' + escapeHtml(projectUrl) + '" target="_blank" rel="noopener noreferrer">View project ↗</a>'
        : '';
      return '<article class="review-card"><div class="review-card-stars" aria-label="' + Number(review.rating) + ' out of 5 stars">' + stars(review.rating) + '</div><blockquote>' + escapeHtml(review.feedback) + '</blockquote><div class="review-card-footer"><div><strong>' + escapeHtml(review.client_name) + '</strong><span>' + escapeHtml(review.service) + '</span></div>' + projectLink + '</div></article>';
    }).join('');
  }

  const form = document.getElementById('reviewForm');
  if (form) {
    const feedback = document.getElementById('reviewFeedback');
    const count = document.getElementById('reviewCount');
    const wordCount = document.getElementById('reviewWordCount');
    const ratingOptions = form.querySelectorAll('.rating-options label');
    const status = document.getElementById('reviewStatus');
    const submit = document.getElementById('reviewSubmit');
    if (feedback && count) feedback.addEventListener('input', () => {
      count.textContent = feedback.value.length;
      if (wordCount) wordCount.textContent = feedback.value.trim() ? feedback.value.trim().split(/\s+/).length : 0;
    });
    form.querySelectorAll('input[name="rating"]').forEach((radio) => {
      radio.addEventListener('change', () => {
        const selected = Number(radio.value);
        ratingOptions.forEach((label, index) => label.classList.toggle('is-active', index < selected));
      });
    });

    let submissionInProgress = false;
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      if (submissionInProgress || form.elements.website.value.trim()) return;
      if (!form.checkValidity()) {
        form.reportValidity();
        return;
      }
      const selectedRating = form.querySelector('input[name="rating"]:checked');
      if (!selectedRating) {
        status.textContent = 'Please choose a star rating.';
        return;
      }
      const projectValue = form.elements.project_url.value.trim();
      if (projectValue && !safeProjectUrl(projectValue)) {
        status.textContent = 'Please enter a valid project link beginning with https://';
        return;
      }
      submissionInProgress = true;
      submit.disabled = true;
      status.textContent = '';
      const payload = {
        client_name: [form.elements.first_name.value.trim(), form.elements.last_name.value.trim()].filter(Boolean).join(' '),
        service: form.elements.service.value,
        rating: Number(selectedRating.value),
        feedback: feedback.value.trim(),
        project_url: projectValue || null,
        status: 'published'
      };
      const { error } = await client.from('client_reviews').insert(payload);
      if (error) {
        console.error('Aceya review submission failed:', error);
        status.textContent = error.code === '42501'
          ? 'We could not save your review because submissions are temporarily unavailable. Please try again later.'
          : 'We could not submit your review just now. Please try again in a moment.';
        submissionInProgress = false;
        submit.disabled = false;
        return;
      }
      form.reset();
      if (count) count.textContent = '0';
      if (wordCount) wordCount.textContent = '0';
      ratingOptions.forEach((label) => label.classList.remove('is-active'));
      status.textContent = 'Thank you. Your review has been published on the Aceya Systems website.';
      submit.textContent = 'Review submitted';
    });
  }

  loadReviews();
})();