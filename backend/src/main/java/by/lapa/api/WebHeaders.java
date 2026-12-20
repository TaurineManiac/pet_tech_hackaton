package by.lapa.api;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import java.io.IOException;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;

@Component
class WebHeaders extends OncePerRequestFilter {
    @Override
    protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response,
                                    FilterChain chain) throws ServletException, IOException {
        String path = request.getRequestURI();
        response.setHeader("X-Content-Type-Options", "nosniff");
        response.setHeader("Referrer-Policy", "no-referrer");
        response.setHeader("X-Frame-Options", "DENY");
        if (path.startsWith("/api/")) {
            response.setHeader("Cache-Control", "no-store");
        } else if (path.equals("/") || path.equals("/index.html")) {
            response.setHeader("Cache-Control", "no-cache");
            response.setHeader("Content-Security-Policy",
                    "default-src 'self'; img-src 'self' https: data:; style-src 'self' 'unsafe-inline'; "
                    + "object-src 'none'; frame-ancestors 'none'; form-action 'self'; base-uri 'none'");
        }
        chain.doFilter(request, response);
    }
}
