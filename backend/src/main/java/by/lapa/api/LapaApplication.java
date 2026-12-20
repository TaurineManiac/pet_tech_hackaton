package by.lapa.api;

import io.swagger.v3.oas.annotations.OpenAPIDefinition;
import io.swagger.v3.oas.annotations.info.Info;
import java.util.Arrays;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.ViewControllerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

@SpringBootApplication
@io.swagger.v3.oas.annotations.security.SecurityScheme(name="session",
        type=io.swagger.v3.oas.annotations.enums.SecuritySchemeType.HTTP, scheme="bearer")
@OpenAPIDefinition(info = @Info(title = "Лапа · API", version = "1.0",
        description = "Каталог питомцев и прозрачные сборы. Валюта BYN. Взносы тестовые, деньги не списываются."))
public class LapaApplication {
    public static void main(String[] args) {
        SpringApplication.run(LapaApplication.class, args);
    }

    @Bean
    WebMvcConfigurer webConfig(@Value("${app.allowed-origins}") String origins) {
        String[] allowed = Arrays.stream(origins.split(",")).map(String::trim)
                .filter(origin -> !origin.isBlank()).toArray(String[]::new);
        return new WebMvcConfigurer() {
            @Override
            public void addCorsMappings(CorsRegistry registry) {
                registry.addMapping("/api/**").allowedOrigins(allowed)
                        .allowedHeaders("Content-Type", "Idempotency-Key", "Authorization")
                        .allowedMethods("GET", "POST", "OPTIONS").maxAge(1800);
            }

            @Override
            public void addViewControllers(ViewControllerRegistry registry) {
                registry.addRedirectViewController("/", "/swagger-ui/index.html");
            }
        };
    }
}
