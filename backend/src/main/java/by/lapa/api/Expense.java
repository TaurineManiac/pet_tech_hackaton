package by.lapa.api;

import static by.lapa.api.ApiModels.*;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import java.time.temporal.ChronoUnit;
import org.hibernate.annotations.Check;

@Entity
@Table(name = "expenses", uniqueConstraints =
        @UniqueConstraint(name = "uq_expense_key", columnNames = {"pet_id", "request_key"}))
@Check(constraints = "amount > 0")
class Expense extends PetEntry {
    @Column(nullable = false, precision = 12, scale = 2)
    BigDecimal amount;
    @Column(nullable = false, length = 120)
    String title;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 30)
    Category category;
    @Column(length = 1000)
    String description;
    @Column(length = 500)
    String receiptUrl;
    @Column(nullable = false)
    Instant spentAt;

    protected Expense() {}

    Expense(Pet pet, String key, CreateExpense input) {
        super(pet, key);
        amount = input.amount().setScale(2);
        title = Inputs.required("title", input.title());
        category = input.category();
        description = Inputs.clean(input.description());
        receiptUrl = Inputs.httpsLink("receiptUrl", input.receiptUrl());
        spentAt = input.spentAt() == null ? createdAt : input.spentAt().truncatedTo(ChronoUnit.MICROS);
    }

    ExpenseView view() {
        return new ExpenseView(id, petId, amount, title, category, description, receiptUrl, spentAt, createdAt);
    }
}
