package by.lapa.api;

import static by.lapa.api.ApiModels.*;

import jakarta.persistence.*;
import java.math.BigDecimal;
import org.hibernate.annotations.Check;

@Entity
@Table(name = "donations", uniqueConstraints =
        @UniqueConstraint(name = "uq_donation_key", columnNames = {"pet_id", "request_key"}))
@Check(constraints = "amount > 0 AND ((is_anonymous AND donor_name IS NULL) OR (NOT is_anonymous AND donor_name IS NOT NULL))")
class Donation extends PetEntry {
    @Column(nullable = false, precision = 12, scale = 2)
    BigDecimal amount;
    @Column(length = 100)
    String donorName;
    @Column(name = "is_anonymous", nullable = false)
    boolean anonymous;
    @Column(name = "donor_comment", length = 500)
    String comment;

    protected Donation() {}

    Donation(Pet pet, String key, CreateDonation input) {
        super(pet, key);
        amount = input.amount().setScale(2);
        anonymous = Boolean.TRUE.equals(input.anonymous());
        donorName = anonymous ? null : Inputs.required("donorName", input.donorName());
        comment = Inputs.clean(input.comment());
    }

    DonationView view() {
        return new DonationView(id, petId, amount, donorName, anonymous, comment, createdAt);
    }
}
