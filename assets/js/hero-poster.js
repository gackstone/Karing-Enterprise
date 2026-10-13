/**
 * BizzFlow POS Hero Poster Interactive Controller
 * Coordinates POS terminal module transitions and ensures accessibility
 */
(function(window) {
    'use strict';

    function initHeroPoster() {
        const stage = document.querySelector('.bf-animated-poster-stage');
        if (!stage) return;

        const slides = stage.querySelectorAll('.bf-terminal-slide');
        const dots = stage.querySelectorAll('.bf-screen-dot');
        if (!slides || slides.length === 0) return;

        let currentIndex = 0;
        let slideTimer = null;
        const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
        const intervalTime = prefersReducedMotion ? 6000 : 3600;

        function showSlide(index) {
            slides.forEach((slide, idx) => {
                if (idx === index) {
                    slide.classList.remove('prev');
                    slide.classList.add('active');
                } else if (idx === currentIndex) {
                    slide.classList.remove('active');
                    slide.classList.add('prev');
                } else {
                    slide.classList.remove('active', 'prev');
                }
            });

            dots.forEach((dot, idx) => {
                dot.classList.toggle('active', idx === index);
            });

            currentIndex = index;
        }

        function nextSlide() {
            const nextIdx = (currentIndex + 1) % slides.length;
            showSlide(nextIdx);
        }

        function startAutoPlay() {
            if (slideTimer) clearInterval(slideTimer);
            slideTimer = setInterval(nextSlide, intervalTime);
        }

        function stopAutoPlay() {
            if (slideTimer) {
                clearInterval(slideTimer);
                slideTimer = null;
            }
        }

        // Allow user pause on hover for accessibility
        stage.addEventListener('mouseenter', stopAutoPlay);
        stage.addEventListener('mouseleave', startAutoPlay);

        // Dot navigation
        dots.forEach((dot, idx) => {
            dot.addEventListener('click', () => {
                showSlide(idx);
                startAutoPlay();
            });
        });

        startAutoPlay();
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', initHeroPoster);
    } else {
        initHeroPoster();
    }
})(window);
