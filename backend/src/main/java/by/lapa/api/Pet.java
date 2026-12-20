package by.lapa.api;

import static by.lapa.api.ApiModels.*;

import jakarta.persistence.*;
import java.math.BigDecimal;
import java.time.Instant;
import org.hibernate.annotations.Check;

@Entity
@Table(name = "pets")
@Check(constraints = "target_amount > 0 AND age_months >= 0")
public class Pet {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;
    // Existing and demo pets have no account owner.
    Long ownerId;
    @Column(nullable = false, length = 80)
    String name;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 30)
    Species species;
    @Column(nullable = false)
    int ageMonths;
    @Column(nullable = false, length = 2000)
    String description;
    @Column(nullable = false, length = 120)
    String shelter;
    @Column(nullable = false, precision = 12, scale = 2)
    BigDecimal targetAmount;
    @Column(length = 100)
    String city;
    @Column(length = 100)
    String breed;
    @Enumerated(EnumType.STRING) @Column(nullable = false, length = 10)
    Gender gender;
    @Column(length = 500)
    String photoUrl;
    @Column(nullable = false, updatable = false)
    Instant createdAt;
}
