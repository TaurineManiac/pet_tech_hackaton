package by.lapa.api;

import jakarta.persistence.*;
import org.springframework.data.jpa.repository.JpaRepository;
import java.util.Optional;

@Entity
@Table(name = "accounts")
class Account {
    @Id @GeneratedValue(strategy = GenerationType.IDENTITY)
    Long id;
    @Column(nullable = false, unique = true, length = 40)
    String login;
    @Column(nullable = false, length = 100)
    String passwordHash;
}

interface Accounts extends JpaRepository<Account, Long> {
    Optional<Account> findByLogin(String login);
}
