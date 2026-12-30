import { DT, advanceReference, timeRetain } from './time.js';
import { receiverIdentity, releaseMagnet } from './magnetic-arrival.js';
import { reservationProgress } from './magnetic-reservation.js';
import { packGroundedMinerals } from './loose-contact.js';

// Authoritative final physical constraints and reservation progress measured
// after all real contact corrections, never from a rendered transform.
export function finishLooseTick({ motions, coordinator }, api) {
    const { canReceiveStone } = api;
    for (const m of motions) {
        const r = m.r;
        if (this.rockMotion.owner[r.id] >= 0) continue;
        releaseInvalidReceiver.call(this, m, canReceiveStone);
        finishGroundVelocity.call(this, m);
        constrainFinalRock.call(this, r);
    }
    // Preserve the deliberately staged prequel. All phase-1 material uses the shared physical contact rules.
    if (this.phase === 1) {
        packGroundedMinerals(this, motions);
        // Judge progress only after every actual floor/bank/loose-contact
        // correction, never from the desired magnetic velocity alone.
        finishReservationProgress.call(this, motions);
        coordinator.finish(motions);
    }
}

function releaseInvalidReceiver(m, canReceiveStone) {
    const r = m.r;
    if (
        m.magnetic &&
        !m.magnetic.future &&
        (!m.to.life ||
            !canReceiveStone(m.to) ||
            this.rockMotion.claim[r.id] !== m.to.id ||
            m.magnetic.key !== receiverIdentity(m.to, m.pickup, r, this.rockMotion))
    ) {
        releaseMagnet(r, m.magnetic, this.rockMotion);
        this.rockMotion.claim[r.id] = -1;
    }
}
function finishGroundVelocity(m) {
    const r = m.r;
    if (this.rockMotion.shot[r.id]) this.rockMotion.shot[r.id] = advanceReference(this.rockMotion.shot[r.id]);
    const ground = this.groundSupportAt(
        this.rockMotion.x[r.id],
        this.rockMotion.y[r.id],
        Math.max(m.start.z, this.rockMotion.z[r.id]),
    ).z;
    const floor =
        ground +
        (this.rockMotion.spent[r.id]
            ? Math.max(3, this.rockMotion.spentSize[r.id] * 0.456)
            : this.rockMotion.shedSize[r.id]
              ? Math.max(3, this.rockMotion.shedSize[r.id] * 0.456)
              : 3);
    if (this.rockMotion.z[r.id] <= floor && (!r.debrisImpact || this.rockMotion.vz[r.id] <= 0)) {
        this.rockMotion.z[r.id] = floor;
        this.rockMotion.vz[r.id] =
            Math.abs(this.rockMotion.vz[r.id]) > 12 ? Math.max(0, -this.rockMotion.vz[r.id] * 0.19) : 0;
        this.rockMotion.vx[r.id] *= timeRetain(0.79);
        this.rockMotion.vy[r.id] *= timeRetain(0.79);
        this.rockMotion.shot[r.id] = 0;
        r.debrisImpact = null;
    }
}
function constrainFinalRock(r) {
    if (
        this.constrain(
            r,
            this.rockMotion.spent[r.id]
                ? Math.max(3, this.rockMotion.spentSize[r.id] * 0.48)
                : this.rockMotion.shedSize[r.id]
                  ? Math.max(3, this.rockMotion.shedSize[r.id] * 0.48)
                  : 3,
            false,
            this.rockMotion,
        )
    )
        r.debrisImpact = null;
}
function finishReservationProgress(motions) {
    for (const m of motions)
        if (
            m.magnetic &&
            this.rockMotion.owner[m.r.id] < 0 &&
            this.rockMotion.claim[m.r.id] === m.to.id &&
            !reservationProgress(m.r, m.magnetic, DT, this.rockMotion)
        ) {
            releaseMagnet(m.r, m.magnetic, this.rockMotion);
            this.rockMotion.claim[m.r.id] = -1;
        }
}
