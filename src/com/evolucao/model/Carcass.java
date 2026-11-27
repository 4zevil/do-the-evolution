package com.evolucao.model;

/**
 * Carcaça física de um animal morto que sofre necrose bacteriana
 * e mineralização, enriquecendo o solo com nitrogênio e biomassa orgânica.
 */
public class Carcass extends Entity {
    private final String speciesName;
    private final int r;
    private final int c;
    private double remainingEnergy;
    private int decayTimer;

    public Carcass(String id, double x, double y, int r, int c, double remainingEnergy) {
        this(id, "Carcaça", x, y, r, c, remainingEnergy);
    }

    public Carcass(String id, String speciesName, double x, double y, int r, int c, double remainingEnergy) {
        super(id, x, y);
        this.speciesName = (speciesName != null && !speciesName.isEmpty()) ? speciesName : "Carcaça";
        this.r = r;
        this.c = c;
        this.remainingEnergy = remainingEnergy;
        this.decayTimer = 0;
    }

    @Override
    public void tick(Season season, GridCell cell) {
        decayTimer++;
        double decayLoss = 0.20;
        if (cell != null) {
            cell.addOrganicBiomass(decayLoss * 0.85);
        }
        remainingEnergy -= decayLoss;
        if (isExpired()) {
            this.alive = false;
        }
    }

    public void tick(GridCell cell) {
        tick(null, cell);
    }

    public boolean isExpired() {
        return remainingEnergy <= 0.0 || decayTimer > 250;
    }

    public double consumeBite(double maxBite) {
        double bite = Math.min(remainingEnergy, maxBite);
        remainingEnergy -= bite;
        if (remainingEnergy <= 0.0) {
            this.alive = false;
        }
        return bite;
    }

    public String getSpeciesName() { return speciesName; }
    public int getR() { return r; }
    public int getC() { return c; }
    public double getRemainingEnergy() { return remainingEnergy; }
    public int getDecayTimer() { return decayTimer; }
}
