package by.lapa.api;

import com.fasterxml.jackson.annotation.JsonAlias;
import io.swagger.v3.oas.annotations.media.Schema;
import jakarta.validation.constraints.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.util.List;
import java.util.Map;

public final class ApiModels {
    private ApiModels() {}

    public enum Species { CAT, DOG, OTHER }
    public enum Gender { FEMALE, MALE, UNKNOWN }
    public enum Status { ACTIVE, COMPLETED }
    public enum Category { FOOD, MEDICINE, SHELTER, TRANSPORT, HYGIENE, OTHER }

    @Schema(example = """
            {"name":"Боня","species":"DOG","ageMonths":24,"description":"Обследование перед переездом в семью","shelter":"Друг","targetAmount":50,"city":"Минск"}
            """)
    public record CreatePet(
            @Schema(example = "Боня") @NotBlank @Size(max = 80) String name,
            @Schema(example = "DOG") @NotNull Species species,
            @Schema(example = "24") @NotNull @PositiveOrZero Integer ageMonths,
            @Schema(example = "Нужно обследование перед переездом в семью.")
            @NotBlank @Size(max = 2000) String description,
            @Schema(example = "Друг") @NotBlank @Size(max = 120) String shelter,
            @Schema(example = "50.00") @NotNull @Positive @Digits(integer = 10, fraction = 2)
            BigDecimal targetAmount,
            @Schema(example = "Минск") @Size(max = 100) String city,
            @Schema(example = "Метис") @Size(max = 100) String breed,
            @Schema(example = "FEMALE") Gender gender,
            @Schema(example = "", description = "HTTPS. Оставьте пустым для локальной заглушки.")
            @Size(max = 500) String photoUrl) {}

    @Schema(example = """
            {"petId":1,"amount":10,"donorName":"Саша","anonymous":false}
            """)
    public record CreateDonation(
            @Schema(example = "1") @NotNull @Positive Long petId,
            @Schema(example = "10.00") @NotNull @Positive @Digits(integer = 10, fraction = 2) BigDecimal amount,
            @Schema(example = "Саша") @Size(max = 100) String donorName,
            @Schema(defaultValue = "false") @JsonAlias("isAnonymous") Boolean anonymous,
            @Schema(example = "Скорее поправляйся!") @Size(max = 500) String comment) {}

    @Schema(example = """
            {"petId":1,"amount":5,"title":"Корм","category":"FOOD"}
            """)
    public record CreateExpense(
            @Schema(example = "1") @NotNull @Positive Long petId,
            @Schema(example = "5.00") @NotNull @Positive @Digits(integer = 10, fraction = 2) BigDecimal amount,
            @Schema(example = "Корм") @NotBlank @Size(max = 120) String title,
            @Schema(example = "FOOD") @NotNull Category category,
            @Size(max = 1000) String description,
            @Schema(description = "HTTPS. Необязательное поле.") @Size(max = 500) String receiptUrl,
            @Schema(description = "По умолчанию текущее время.") @PastOrPresent Instant spentAt) {}

    public record PetView(
            long id, String name, Species species, int ageMonths, String description, String shelter,
            String city, String breed, Gender gender, String photoUrl, Status status,
            BigDecimal targetAmount, BigDecimal collectedAmount, BigDecimal remainingAmount,
            BigDecimal progressPercent, BigDecimal spentAmount, BigDecimal balance,
            long interestCount, Instant createdAt) {}

    public record DonationView(long id, long petId, BigDecimal amount, String donorName,
                               boolean anonymous, String comment, Instant createdAt) {}

    public record ExpenseView(long id, long petId, BigDecimal amount, String title, Category category,
                              String description, String receiptUrl, Instant spentAt, Instant createdAt) {}

    public record InterestView(long id, long petId, Instant createdAt) {}

    public record Report(String currency, BigDecimal totalCollected, BigDecimal totalSpent,
                         BigDecimal balance, long completedCount, List<PetView> pets,
                         List<ExpenseView> expenses) {}

    public record ErrorView(String code, String message, Map<String, String> fields) {}
}
